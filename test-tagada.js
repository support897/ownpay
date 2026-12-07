// TagadaPay connector against a stand-in TagadaPay. Run: node test-tagada.js
const http=require('http'),crypto=require('crypto'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-tagada.json';fs.rmSync(DB,{force:true});const G='http://localhost:3557',BK='http://localhost:5779',TG='http://localhost:5889';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const WH='bankwebhooksecret',AK='adm1',calls=[];const pays=new Map();
const tg=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{const b=d?JSON.parse(d):{};calls.push({m:q.method,u:q.url,b,auth:q.headers.authorization});s.setHeader('content-type','application/json');
 if(q.headers.authorization!=='Bearer tkey'){s.statusCode=401;return s.end('{"message":"bad key"}')}
 const u=q.url.replace('/api/public/v1','');
 if(u==='/auth/test')return s.end('{"ok":true}');
 if(u==='/payment-instruments/create-from-token'){if(b.storeId!=='store_1'||!b.tagadaToken){s.statusCode=400;return s.end('{"message":"bad"}')}return s.end(JSON.stringify({paymentInstrument:{id:'pi_'+b.tagadaToken,customerId:'cus_1',card:{last4:'4242'}},customer:{id:'cus_1',email:b.customerData.email}}))}
 if(u==='/payments/process'){const id='pay_'+pays.size;const i=b.paymentInstrumentId;let st='succeeded',ex={};
  if(b.amount<1||b.storeId!=='store_1'){s.statusCode=400;return s.end('{"message":"bad amount"}')}
  if(i==='pi_tok_decline'||i==='pi_tok_bad')st='declined';else if(i==='pi_tok_3ds'&&b.initiatedBy!=='merchant'){st='requires_action';ex={requireAction:'redirect',requireActionData:{metadata:{threedsSession:{acsChallengeUrl:'https://bank.test/acs'}}}}}
  pays.set(id,{st,b});return s.end(JSON.stringify({payment:{id,amount:b.amount,currency:b.currency,status:st,subStatus:st==='declined'?'insufficient_funds':'approved',requireAction:'none',...ex}}))}
 const gp=u.match(/^\/payments\/(\w+)$/);if(gp&&q.method==='GET'){const p=pays.get(gp[1]);if(p&&p.st==='requires_action')p.st='succeeded';return s.end(JSON.stringify({id:gp[1],status:p?p.st:'unknown'}))}
 if(u==='/payments/refund')return s.end(JSON.stringify({status:'refunded'}));
 s.statusCode=404;s.end('{}')})}).listen(5889);
const bank=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{s.setHeader('content-type','application/json');if(q.url==='/pay'){const n=Math.random().toString(16).slice(2,8);return s.end(JSON.stringify({session:{id:'bk_'+n,link:'https://pay.thebank.test/c/'+n}}))}s.end('{"ok":true}')})}).listen(5779);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3557,BASE_URL:G,DB_FILE:DB,ALLOW_PRIVATE_BANK_HOSTS:'1',TAGADA_BASE:TG,TICK_MS:3600000,ADMIN_KEY:AK,ALLOW_TIME_TRAVEL:'1'}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());return {cookie,...m,H:{authorization:'Bearer '+m.key}}}
const mk=(a,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:a.H,body:JSON.stringify({currency:'AUD',...o})}).then(async r=>({st:r.status,...await r.json()}));
const post=(a,path,o)=>fetch(G+path,{method:'POST',redirect:'manual',headers:F({cookie:a.cookie,accept:'application/json'}),body:new URLSearchParams(o)});
const tokPost=(url,tok,extra={})=>fetch(url+'/tagada',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tagadaToken:tok,...extra})}).then(async r=>({st:r.status,...await r.json()}));
const TC={bank:'tagada',key:'tkey',store_id:'store_1',mode:'test'};
const CUSTOM={bank:'custom',label:'Bank Two',checkout_url:BK+'/pay',auth_header:'x-api-key',auth_prefix:'',key:'k2',body:'{"amount":"{{amount}}","ref":"{{id}}"}',url_path:'session.link',id_path:'session.id',sig_header:'x-bank-sig',whsec:WH,event_path:'type',pay_id_path:'data.ref',ref_path:'data.pid',paid:'paid.ok',failed:'paid.no',mode:'live'};
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 ok((await post(A,'/dashboard/bank/connect',{...TC,key:'wrong'})).status===400,'wrong TagadaPay key refused');
 ok((await post(A,'/dashboard/bank/connect',{...TC,store_id:''})).status===400,'missing store ID refused');
 const cn=await post(A,'/dashboard/bank/connect',TC).then(r=>r.json());ok(cn.ok,'TagadaPay connected');A.acct=cn.acct;
 const js=await fetch(G+'/tagada.js');const jt=await js.text();ok(js.status===200&&jt.length>50000&&jt.includes('TagadaTokenize'),'card tokenizer script is served');
 let r=await mk(A,{amount:4999,order_id:'T1',email:'t@t.test',name:'Ann Lee'});ok(r.st===200,'session made');
 const pg=await fetch(r.url).then(r=>r.text());ok(pg.includes('/tagada.js')&&pg.includes('id=tf')&&!pg.includes('name=card'),'customer gets the locked-card page');
 const p1=await tokPost(r.url,'tok_good');ok(p1.status==='paid'&&p1.next===`/pay/${r.id}`,'good card: paid');
 const pc=calls.find(c=>c.u.endsWith('/payments/process'));ok(pc&&pc.b.amount===4999&&pc.b.currency==='AUD'&&pc.b.orderId===r.id&&pc.b.storeId==='store_1'&&pc.auth==='Bearer tkey','TagadaPay got the right amount, order, store and key');
 ok(calls.find(c=>c.u.endsWith('create-from-token')).b.customerData.firstName==='Ann','name passed on');
 ok((await fetch(r.url).then(r=>r.text())).includes('Payment received'),'payment page shows paid');
 ok((await fetch(G+'/dashboard?tab=customers',{headers:{cookie:A.cookie}}).then(r=>r.text())).includes('t@t.test'),'customer saved');
 ok((await tokPost(r.url,'tok_good')).st===409,'a paid payment cannot be charged again');
 const rf=await fetch(G+`/v1/payments/${r.id}/refund`,{method:'POST',headers:A.H}).then(r=>r.json());ok(rf.status==='refunded'&&calls.some(c=>c.u.endsWith('/payments/refund')&&c.b.paymentIds[0]==='pay_0'),'refund goes to TagadaPay');
 // 3DS
 r=await mk(A,{amount:3000,order_id:'T2',email:'s@t.test'});const p3=await tokPost(r.url,'tok_3ds');ok(p3.next.startsWith('https://bank.test/acs?returnUrl=')&&decodeURIComponent(p3.next).includes(`/bank/return/${A.acct}/main/${r.id}`),'extra bank check: customer sent to bank page with a way back');
 const bk=await fetch(`${G}/bank/return/${A.acct}/main/${r.id}?paymentId=whatever`,{redirect:'manual'});ok(bk.status===303&&(await fetch(r.url).then(r=>r.text())).includes('Payment received'),'back from the bank check: Velour asks TagadaPay and marks it paid');
 // decline
 r=await mk(A,{amount:3000,order_id:'T3',email:'d@t.test'});const pd=await tokPost(r.url,'tok_decline');ok(pd.error&&pd.status==='failed'&&!(await fetch(r.url).then(r=>r.text())).includes('Payment received'),'declined card: not paid, reason shown');
 ok((await fetch(r.url).then(r=>r.text())).includes('did not go through'),'no other gateway: fails honestly');
 // cascade to second gateway
 await post(A,'/dashboard/bank/connect',CUSTOM);r=await mk(A,{amount:3000,order_id:'T4',email:'c@t.test'});const pe=await tokPost(r.url,'tok_decline');
 ok(pe.status==='pending'&&pe.next===`/pay/${r.id}`,'decline with a second gateway: moves on');
 ok((await fetch(r.url,{redirect:'manual'})).headers.get('location')?.startsWith('https://pay.thebank.test/'),'customer sent to the next gateway');
 // subscription renewal on saved card
 const C=await acct('c@c.test');await post(C,'/dashboard/bank/connect',TC);
 const sb=await mk(C,{amount:1900,mode:'subscription',interval:'month',order_id:'S1',email:'s@s.test'});await tokPost(sb.url,'tok_good');
 let subs=await fetch(G+'/v1/subscriptions',{headers:C.H}).then(r=>r.json());ok(subs.length===1&&subs[0].status==='active','subscription created from the saved card');
 const n0=calls.length;const bill=await fetch(`${G}/v1/admin/bill?admin=${AK}&advance_ms=${40*864e5}`).then(r=>r.json());
 const rc=calls.slice(n0).find(c=>c.u.endsWith('/payments/process'));ok(bill.billed>=1&&rc&&rc.b.paymentInstrumentId==='pi_tok_good'&&rc.b.initiatedBy==='merchant'&&rc.b.reasonType==='recurring'&&rc.b.customerId==='cus_1'&&rc.b.amount===1900,'renewal charged on the saved card, merchant-started');
 subs=await fetch(G+'/v1/subscriptions',{headers:C.H}).then(r=>r.json());ok(subs[0].invoices.length===2&&subs[0].invoices[1].status==='paid','renewal recorded');
 // isolation / wrong type
 const o=await mk(B,{amount:2000,order_id:'B1'});ok((await tokPost(o.url,'tok_good')).st===409,'payment without a Tagada gateway refuses card posts');
 ok((await tokPost(`${G}/pay/nonexistent`,'tok')).st===409,'unknown payment refused');
 ok(!JSON.stringify(calls).includes('4242424242424242')&&!(await fetch(G+'/dashboard?tab=bank',{headers:{cookie:A.cookie}}).then(r=>r.text())).includes('tkey'),'no card number seen, API key never shown');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();tg.close();bank.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
