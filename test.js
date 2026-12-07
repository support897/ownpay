const http=require('http'),crypto=require('crypto'),{spawn}=require('child_process'),fs=require('fs');
fs.rmSync('db.json',{force:true});
const G='http://localhost:3222',ADMIN='admin_testkey';let pass=0,fail=0;
const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const hooks=[];let whsec;
const store=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{
 const good=crypto.createHmac('sha256',whsec||'').update(d).digest('hex')===q.headers['x-signature'];hooks.push({...JSON.parse(d),good});s.end('ok')})}).listen(3333);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3222,BASE_URL:G,ADMIN_KEY:ADMIN,TICK_MS:3600000,RETRY_MS:1000}});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const J=(p,o={})=>fetch(G+p,o).then(r=>r.json());
const pay=(id,card)=>fetch(G+'/pay/'+id,{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:'name=T&card='+card+'&exp=12/30&cvc=123'});
(async()=>{await sleep(1200);
 const m=await J('/v1/merchants?admin='+ADMIN,{method:'POST',body:'{"name":"Test"}'});whsec=m.whsec;
 const H={authorization:'Bearer '+m.key};const mk=(o)=>J('/v1/sessions',{method:'POST',headers:H,body:JSON.stringify({currency:'AUD',webhook_url:'http://localhost:3333/hook',...o})});
 ok((await J('/v1/sessions',{method:'POST',headers:{authorization:'Bearer bad'},body:'{}'})).error,'bad API key rejected');
 // one-off
 let s1=await mk({amount:4999,order_id:'A1'});const page=await fetch(s1.url).then(r=>r.text());
 ok(page.includes('$49.99')&&page.includes('Apple Pay'),'checkout page shows amount + wallet button');
 let r=await pay(s1.id,'4242424242424242');ok(r.status===303,'pay redirects');await sleep(300);
 ok(hooks.some(h=>h.type==='payment.paid'&&h.order_id==='A1'&&h.good),'payment.paid webhook, signature valid');
 let s2=await mk({amount:1000,order_id:'A2'});await pay(s2.id,'4000000000000002');await sleep(300);
 ok(hooks.some(h=>h.type==='payment.failed'&&h.order_id==='A2'),'declined card -> payment.failed');
 ok((await fetch(G+'/dashboard?key='+ADMIN+'&refund='+s1.id).then(r=>r.text())).includes('refunded'),'refund from dashboard');
 // subscription good
 let s3=await mk({amount:2900,order_id:'S1',mode:'subscription',interval:'month',email:'a@b.c'});await pay(s3.id,'4242424242424242');await sleep(300);
 let subs=await J('/v1/subscriptions',{headers:H});const sb=subs.find(x=>x.order==='S1');
 ok(sb&&sb.status==='active'&&sb.last4==='4242'&&!sb.token,'subscription created, no card token leaked');
 ok(sb.invoices.length===1,'first invoice paid at signup');
 ok((await J('/v1/admin/bill?admin='+ADMIN+'&advance_ms=1000')).billed===0,'not billed before due date');
 for(let i=1;i<=3;i++)await J(`/v1/admin/bill?admin=${ADMIN}&advance_ms=${i*2592e6+1e3}`);await sleep(300);
 let sb2=(await J('/v1/subscriptions/'+sb.id,{headers:H}));
 ok(sb2.invoices.filter(i=>i.status==='paid').length===4,'3 monthly renewals auto-charged (4 paid invoices)');
 ok(hooks.filter(h=>h.type==='invoice.paid'&&h.good).length===3,'3 invoice.paid webhooks, signed');
 ok(!sb2.invoices.some(i=>i.status==='failed'),'no double charges for same period');
 // failing renewal
 let s4=await mk({amount:900,order_id:'S2',mode:'subscription',interval:'week'});await pay(s4.id,'4000000000000341');await sleep(300);
 const f=(await J('/v1/subscriptions',{headers:H})).find(x=>x.order==='S2');
 let t=Date.now()+6048e5+1e3;
 await J(`/v1/admin/bill?admin=${ADMIN}&advance_ms=${6048e5+1e3}`);
 ok((await J('/v1/subscriptions/'+f.id,{headers:H})).status==='past_due','failed renewal -> past_due');
 await sleep(1100);await J(`/v1/admin/bill?admin=${ADMIN}&advance_ms=${6048e5+4e3}`);
 await sleep(1100);await J(`/v1/admin/bill?admin=${ADMIN}&advance_ms=${6048e5+9e3}`);await sleep(300);
 ok((await J('/v1/subscriptions/'+f.id,{headers:H})).status==='canceled','3 failed retries -> canceled');
 ok(hooks.filter(h=>h.type==='invoice.failed').length===2&&hooks.some(h=>h.type==='subscription.canceled'&&h.reason==='payment_failed'),'invoice.failed x2 + canceled webhooks');
 // cancel
 let s5=await mk({amount:500,order_id:'S3',mode:'subscription',interval:'day'});await pay(s5.id,'4242424242424242');await sleep(300);
 const c=(await J('/v1/subscriptions',{headers:H})).find(x=>x.order==='S3');
 await J(`/v1/subscriptions/${c.id}/cancel`,{method:'POST',headers:H});
 await J(`/v1/admin/bill?admin=${ADMIN}&advance_ms=${864e5*3}`);
 const c2=await J('/v1/subscriptions/'+c.id,{headers:H});
 ok(c2.status==='canceled'&&c2.invoices.length===1,'cancel stops future charges');
 ok(!fs.readFileSync('db.json','utf8').includes('4242424242424242'),'raw card number never stored');
 ok((await fetch(G+'/dashboard').then(r=>r.status))===401,'dashboard locked without key');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();store.close();fs.rmSync('db.json',{force:true});process.exit(fail?1:0);
})();
