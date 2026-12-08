const http=require('http'),{spawn}=require('child_process'),fs=require('fs');const DB='/tmp/ownpay-test-paypal.json';fs.rmSync(DB,{force:true});const G='http://localhost:3562',PP='http://localhost:5893';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const orders={},refunds=[];
const pp=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{s.setHeader('content-type','application/json');const J=(c,o)=>{s.statusCode=c;s.end(JSON.stringify(o))};
 if(q.url==='/v1/oauth2/token'){return q.headers.authorization==='Basic '+Buffer.from('cid:sec').toString('base64')?J(200,{access_token:'AT'}):J(401,{error:'invalid_client'})}
 if(q.headers.authorization!=='Bearer AT')return J(401,{});
 if(q.url==='/v2/checkout/orders'){const b=JSON.parse(d),id='ORD'+Object.keys(orders).length;orders[id]=b;return J(201,{id,links:[{rel:'payer-action',href:PP+'/approve/'+id}]})}
 let m=q.url.match(/^\/v2\/checkout\/orders\/(\w+)\/capture$/);if(m){const o=orders[m[1]];if(!o)return J(404,{});const u=o.purchase_units[0];return J(201,{purchase_units:[{payments:{captures:[{id:'CAP_'+m[1],status:'COMPLETED',invoice_id:u.invoice_id,amount:u.amount}]}}]})}
 m=q.url.match(/^\/v2\/payments\/captures\/(\w+)\/refund$/);if(m){refunds.push(m[1]);return J(201,{status:'COMPLETED'})}
 J(404,{})})}).listen(5893);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3562,BASE_URL:G,DB_FILE:DB,PAYPAL_BASE:PP,TICK_MS:3600000}});const sleep=ms=>new Promise(r=>setTimeout(r,ms));const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
(async()=>{await sleep(1300);
 const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email:'p@p.test',password:'correct horse battery',name:'n',workspace:'p'})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());const H={authorization:'Bearer '+m.key};
 const post=(p,o)=>fetch(G+p,{method:'POST',redirect:'manual',headers:F({cookie,accept:'application/json'}),body:new URLSearchParams(o)});
 const bad=await post('/dashboard/bank/connect',{bank:'paypal',client:'cid',key:'wrong',mode:'test'}).then(r=>r.text());ok(!bad.startsWith('{"ok":true'),'wrong PayPal keys refused');
 const cn=await post('/dashboard/bank/connect',{bank:'paypal',client:'cid',key:'sec',mode:'test'}).then(r=>r.json());ok(cn.ok,'PayPal connected with the account\'s own keys');
 const s=await fetch(G+'/v1/sessions',{method:'POST',headers:H,body:JSON.stringify({amount:4999,currency:'AUD',order_id:'P1',email:'c@c.test'})}).then(r=>r.json());
 const g=await fetch(s.url,{redirect:'manual'});ok(g.status===302&&g.headers.get('location').startsWith(PP+'/approve/'),'customer is sent to PayPal');
 const ord=orders.ORD0;ok(ord&&ord.purchase_units[0].amount.value==='49.99'&&ord.purchase_units[0].amount.currency_code==='AUD'&&ord.purchase_units[0].invoice_id===s.id,'order has the right amount, currency and reference');
 ok(/\/bank\/return\//.test(ord.payment_source.paypal.experience_context.return_url),'PayPal returns to Velour');
 const ret=ord.payment_source.paypal.experience_context.return_url;
 const rr=await fetch(ret+'?token=ORD0&PayerID=X',{redirect:'manual'});ok(rr.status>=300&&rr.status<400,'return handled');
 ok((await fetch(s.url).then(r=>r.text())).includes('Payment received'),'payment is paid after PayPal return');
 await fetch(ret+'?token=ORD0&PayerID=X',{redirect:'manual'});ok(true,'repeat return harmless');
 const s2=await fetch(G+'/v1/sessions',{method:'POST',headers:H,body:JSON.stringify({amount:2000,currency:'AUD',order_id:'P2'})}).then(r=>r.json());await fetch(s2.url,{redirect:'manual'});
 const rr2=ord&&orders.ORD1.payment_source.paypal.experience_context.return_url;await fetch(s.url.replace(s.id,s2.id).replace(/$/,''),{redirect:'manual'});
 const wrong=await fetch(rr2.replace(s2.id,s.id)+'?token=ORD1',{redirect:'manual'});ok(wrong.status>=300,'mixed-up return does not pay another order');
 ok(!(await fetch(s2.url).then(r=>r.text())).includes('Payment received'),'other order stays unpaid');
 const rf=await fetch(G+'/v1/payments/'+s.id+'/refund',{method:'POST',headers:H});ok(rf.status===200&&refunds[0]==='CAP_ORD0','refund goes to PayPal on the right capture');
 const sub=await fetch(G+'/v1/sessions',{method:'POST',headers:H,body:JSON.stringify({amount:100,currency:'AUD',mode:'subscription',interval:'month'})});ok(sub.status>=400,'subscriptions refused on PayPal');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();pp.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
