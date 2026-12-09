// End to end: accounts, isolation, teams, roles, payments, subscriptions, webhooks. Run: node test.js
const http=require('http'),crypto=require('crypto'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test.json';fs.rmSync(DB,{force:true});
const G='http://localhost:3222';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hooks=[];let secA='';
const mkStore=port=>http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{hooks.push({...JSON.parse(d),good:crypto.createHmac('sha256',secA).update(d).digest('hex')===q.headers['x-signature']});s.end('ok')})}).listen(port);
const store=mkStore(3333);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3222,BASE_URL:G,DB_FILE:DB,ADMIN_KEY:'adm',ALLOW_TIME_TRAVEL:'1',TICK_MS:3600000,RETRY_MS:1000}});
function client(){let c='';return async(path,o={})=>{const r=await fetch(G+path,{method:o.method||(o.form||o.json?'POST':'GET'),redirect:'manual',headers:{...(c?{cookie:c}:{}),...(o.form?{'content-type':'application/x-www-form-urlencoded'}:{}),...(o.headers||{})},body:o.form?new URLSearchParams(o.form).toString():o.json?JSON.stringify(o.json):undefined});
 const sc=r.headers.get('set-cookie');if(sc){const v=sc.split(';')[0];c=v.endsWith('=')?'':v}r.cookieFlags=sc||'';r.body_=await r.text();return r}}
const signup=(c,email,pw='correct horse battery',extra={})=>c('/signup',{form:{email,password:pw,name:email.split('@')[0],workspace:email.split('@')[0]+' Co',...extra}});
(async()=>{await sleep(1300);
 const A=client(),B=client(),V=client(),X=client(),anon=client();
 // sign up and sign in
 ok((await signup(A,'alice@a.test','short')).status===400,'short password refused');
 const ra=await signup(A,'alice@a.test');ok(ra.status===303&&/HttpOnly/.test(ra.cookieFlags)&&/SameSite=Lax/.test(ra.cookieFlags),'sign up works, cookie is HttpOnly + SameSite');
 ok((await signup(client(),'alice@a.test')).status===400,'same email cannot sign up twice');
 ok((await A('/dashboard?tab=payments')).status===200,'signed-in owner sees dashboard');
 ok((await anon('/dashboard')).status===401,'dashboard locked without sign-in');
 const L=client();ok((await L('/login',{form:{email:'alice@a.test',password:'wrong password!!'}})).status===401,'wrong password refused');
 ok((await L('/login',{form:{email:'alice@a.test',password:'correct horse battery'}})).status===303,'right password signs in');
 ok(!fs.readFileSync(DB,'utf8').includes('correct horse'),'password is never stored as text');
 // stores
 const sa=JSON.parse((await A('/dashboard/store',{form:{name:'A Shop'},headers:{accept:'application/json'}})).body_);secA=sa.whsec;
 await signup(B,'bob@b.test');const sb=JSON.parse((await B('/dashboard/store',{form:{name:'B Shop'},headers:{accept:'application/json'}})).body_);
 ok(sa.key.startsWith('sk_test_')&&sa.key!==sb.key,'each account gets its own keys');
 ok(!fs.readFileSync(DB,'utf8').includes(sa.key),'API key is not stored in plain text');
 const api=(k,path,o={})=>fetch(G+path,{method:o.method||'POST',headers:{authorization:'Bearer '+k},body:o.body}).then(r=>r.json());
 const mk=(k,o)=>api(k,'/v1/sessions',{body:JSON.stringify({currency:'AUD',webhook_url:'http://localhost:3333/hook',...o})});
 const pay=(id,card)=>fetch(G+'/pay/'+id,{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:'name=T&card='+card+'&exp=12/30&cvc=123'});
 ok((await api('bad','/v1/sessions',{body:'{}'})).error,'bad API key rejected');
 ok((await mk(sa.key,{amount:5})).error,'tiny amount refused');
 // payments
 const p1=await mk(sa.key,{amount:4999,order_id:'ALICE-ORDER-1'});
 const page=await fetch(p1.url).then(r=>r.text());ok(page.includes('49.99')&&page.includes('Apple Pay'),'checkout page shows amount + wallet note');
 ok((await pay(p1.id,'4242424242424242')).status===303,'card paid');await sleep(300);
 ok(hooks.some(h=>h.type==='payment.paid'&&h.order_id==='ALICE-ORDER-1'&&h.good),'store gets signed payment.paid');
 const p2=await mk(sa.key,{amount:1000,order_id:'ALICE-DECLINE'});await pay(p2.id,'4000000000000002');await sleep(300);
 ok(hooks.some(h=>h.type==='payment.failed'&&h.order_id==='ALICE-DECLINE'),'declined card -> payment.failed');
 // subscriptions
 const s1=await mk(sa.key,{amount:2900,order_id:'ALICE-SUB',mode:'subscription',interval:'month',email:'x@y.z'});await pay(s1.id,'4242424242424242');await sleep(300);
 let subs=await api(sa.key,'/v1/subscriptions',{method:'GET'});const sub=subs.find(x=>x.order==='ALICE-SUB');
 ok(sub&&sub.status==='active'&&sub.last4==='4242'&&!sub.token,'subscription created, no card token leaked');
 const bill=ms=>fetch(`${G}/v1/admin/bill?admin=adm&advance_ms=${ms}`).then(r=>r.json());
 ok((await bill(1000)).billed===0,'not billed before due date');
 for(let i=1;i<=3;i++)await bill(i*2592e6+1e3);await sleep(300);
 const sub2=await api(sa.key,'/v1/subscriptions/'+sub.id,{method:'GET'});
 ok(sub2.invoices.filter(i=>i.status==='paid').length===4&&!sub2.invoices.some(i=>i.status==='failed'),'3 monthly renewals charged once each, no double charge');
 ok(hooks.filter(h=>h.type==='invoice.paid'&&h.good).length===3,'3 signed invoice.paid webhooks');
 const s2=await mk(sa.key,{amount:900,order_id:'ALICE-BADRENEW',mode:'subscription',interval:'week'});await pay(s2.id,'4000000000000341');await sleep(300);
 const f=(await api(sa.key,'/v1/subscriptions',{method:'GET'})).find(x=>x.order==='ALICE-BADRENEW');const W=6048e5;
 await bill(W+1e3);ok((await api(sa.key,'/v1/subscriptions/'+f.id,{method:'GET'})).status==='past_due','failed renewal -> past due');
 await sleep(1100);await bill(W+4e3);await sleep(1100);await bill(W+9e3);await sleep(300);
 ok((await api(sa.key,'/v1/subscriptions/'+f.id,{method:'GET'})).status==='canceled'&&hooks.some(h=>h.type==='subscription.canceled'&&h.reason==='payment_failed'),'3 failed tries -> canceled');
 // webhook retry when the store is down
 const p3=await mk(sa.key,{amount:700,order_id:'ALICE-RETRY',webhook_url:'http://localhost:3335/hook'});await pay(p3.id,'4242424242424242');await sleep(300);
 const store2=mkStore(3335);const r=await bill(0);await sleep(400);
 ok(hooks.some(h=>h.order_id==='ALICE-RETRY'&&h.good),'webhook that failed is delivered later');store2.close();
 // ---------- NOTHING MIXES ----------
 const bp=(await B('/dashboard?tab=payments')).body_,bs=(await B('/dashboard?tab=subscriptions')).body_,bo=(await B('/dashboard')).body_;
 ok(!/ALICE|49\.99/.test(bp+bs+bo),"Bob's dashboard shows none of Alice's payments or subscriptions");
 const pb=await mk(sb.key,{amount:1234,order_id:'BOB-ORDER',webhook_url:'http://localhost:3333/hook'});await pay(pb.id,'4242424242424242');
 const ap=(await A('/dashboard?tab=payments')).body_;ok(ap.includes('ALICE-ORDER-1')&&!ap.includes('BOB-ORDER'),"Alice sees hers, never Bob's");
 ok((await B('/dashboard/refund',{form:{id:p1.id}})).status===404&&(await A('/dashboard?tab=payments')).body_.includes('Refund'),"Bob cannot refund Alice's payment (dashboard)");
 ok((await api(sb.key,`/v1/payments/${p1.id}/refund`)).error==='not found',"Bob's API key cannot refund Alice's payment");
 ok((await B('/dashboard/cancel',{form:{id:sub.id}})).status===404&&(await api(sa.key,'/v1/subscriptions/'+sub.id,{method:'GET'})).status==='active',"Bob cannot cancel Alice's subscription");
 ok((await api(sb.key,'/v1/subscriptions',{method:'GET'})).length===0&&(await api(sb.key,'/v1/subscriptions/'+sub.id,{method:'GET'})).error,"Bob's key cannot see Alice's subscriptions");
 ok(!(await B('/dashboard?tab=connect')).body_.includes(sa.key.slice(0,14)),"Bob never sees Alice's keys");
 ok((await B('/dashboard/store',{form:{name:'x'},headers:{origin:'https://evil.test'}})).status===403,'other websites cannot post as you');
 // ---------- TEAM ----------
 const inv=(await A('/dashboard/invite',{form:{email:'viv@v.test',role:'viewer'}})).body_;const link=(inv.match(/signup\?invite=([a-f0-9]+)/)||[])[1];ok(!!link,'owner can create an invite link');
 const mal=await signup(X,'mallory@m.test','correct horse battery',{invite:link});ok(!(await X('/dashboard?tab=payments')).body_.includes('ALICE-ORDER-1'),"someone else's email cannot use the invite");
 await signup(V,'viv@v.test','correct horse battery',{invite:link});
 const vp=(await V('/dashboard?tab=payments')).body_;ok(vp.includes('ALICE-ORDER-1')&&!vp.includes('>Refund<'),'invited viewer sees the team data, no refund button');
 ok((await V('/dashboard/refund',{form:{id:p1.id}})).status===403,'viewer cannot refund');
 ok((await V('/dashboard/store',{form:{name:'z'}})).status===403&&(await V('/dashboard/invite',{form:{email:'q@q.test'}})).status===403,'viewer cannot add stores or invite');
 ok(!(await V('/dashboard?tab=connect')).body_.includes('data-copy="sk_test'),'viewer never sees keys');
 const al=await A('/dashboard?tab=team');const uid=(al.body_.match(/name=uid value="([^"]+)"/)||[])[1];
 ok((await A('/dashboard/member/remove',{form:{uid}})).status===303&&(await V('/dashboard')).status===403,'owner removes viewer, access ends');
 // admin role
 const inv2=(await A('/dashboard/invite',{form:{email:'adam@ad.test',role:'admin'}})).body_;const l2=(inv2.match(/signup\?invite=([a-f0-9]+)/)||[])[1];const AD=client();await signup(AD,'adam@ad.test','correct horse battery',{invite:l2});
 ok((await AD('/dashboard/refund',{form:{id:p1.id}})).status===303&&(await AD('/dashboard?tab=payments')).body_.includes('refunded'),'admin can refund');
 ok((await AD('/dashboard/member/remove',{form:{uid}})).status===403,'admin cannot remove people (owner only)');
 // keys
 const roll=(await A('/dashboard/roll',{form:{id:sa.id}})).body_;const nk=(roll.match(/sk_test_[a-f0-9]{32}/)||[])[0];
 ok(nk&&(await mk(sa.key,{amount:500})).error&&!(await mk(nk,{amount:500})).error,'new keys work, old keys stop');
 ok(!fs.readFileSync(DB,'utf8').includes('4242424242424242'),'raw card number never stored');
 ok((await fetch(G+'/health').then(r=>r.json())).ok,'health check');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();store.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})();
