// Several gateways, NMI, cascade, order-value rules, vault renewals. Stand-in NMI and stand-in bank. Run: node test-orchestrator.js
const http=require('http'),crypto=require('crypto'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-orch.json';fs.rmSync(DB,{force:true});const G='http://localhost:3556',BK='http://localhost:5778',NM='http://localhost:5888';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const WH='bankwebhooksecret',AK='adm1';
// ---- stand-in NMI ----
const sess=new Map(),nmiCalls=[];const xf=(t,n)=>{const m=t.match(new RegExp(`<${n}>([^<]*)</${n}>`));return m?m[1]:undefined};
const nmi=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{
 if(q.url==='/api/v2/three-step'){if(d.includes('<sale>')){if(xf(d,'api-key')!=='nmikey')return s.end('<response><result>3</result><result-text>bad key</result-text></response>');const tok='t'+sess.size+Math.random().toString(16).slice(2,8);sess.set(tok,{order:xf(d,'order-id'),amount:xf(d,'amount'),redirect:xf(d,'redirect-url'),ac:d.includes('<add-customer>'),cur:xf(d,'currency')});return s.end(`<response><result>1</result><result-text>Step 1 completed</result-text><transaction-id>0</transaction-id><result-code>100</result-code><form-url>${NM}/form/${tok}</form-url></response>`)}
  if(d.includes('<complete-action>')){const x=sess.get(xf(d,'token-id'));if(!x||!x.res)return s.end('<response><result>3</result><result-text>no such token</result-text></response>');
   return s.end(`<response><result>${x.res.ok?1:2}</result><result-text>${x.res.ok?'SUCCESS':'DECLINE'}</result-text><transaction-id>tx_${x.order}</transaction-id><order-id>${x.order}</order-id><amount>${x.res.amount||x.amount}</amount>${x.ac&&x.res.ok?'<customer-vault-id>v_'+x.order+'</customer-vault-id>':''}</response>`)}}
 const fm=q.url.match(/^\/form\/(\w+)$/);if(fm){const x=sess.get(fm[1]),f=Object.fromEntries(new URLSearchParams(d));if(!x)return s.end('x');
  const num=f['billing-cc-number']||'',good=num.length>=13&&/^\d{4}$/.test(f['billing-cc-exp']||'')&&f['billing-first-name']!==undefined&&f['billing-cvv'];
  x.res=!good?{ok:false}:num==='4000000000000002'?{ok:false}:num==='4111111111110000'?{ok:true,amount:'1.00'}:{ok:true};x.posted=f;
  s.writeHead(303,{location:x.redirect+(x.redirect.includes('?')?'&':'?')+'token-id='+fm[1]});return s.end()}
 if(q.url==='/api/transact.php'){const f=Object.fromEntries(new URLSearchParams(d));nmiCalls.push(f);const R=(r,t)=>s.end(new URLSearchParams({response:r,responsetext:t,transactionid:'tx_'+(f.orderid||'r')}).toString());
  if(f.security_key!=='nmikey')return R('3','Authentication Failed');if(f.type==='validate')return R('1','OK');
  if(f.type==='sale')return f.customer_vault_id==='v_bad'?R('2','DECLINE'):R('1','SUCCESS');if(f.type==='refund')return R('1','SUCCESS');return R('3','?')}
 s.statusCode=404;s.end('')})}).listen(5888);
// ---- stand-in bank (custom form) ----
const bank=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{s.setHeader('content-type','application/json');if(q.url==='/pay'){const n=Math.random().toString(16).slice(2,8);return s.end(JSON.stringify({session:{id:'bk_'+n,link:'https://pay.thebank.test/c/'+n}}))}s.end('{"ok":true}')})}).listen(5778);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3556,BASE_URL:G,DB_FILE:DB,ALLOW_PRIVATE_BANK_HOSTS:'1',NMI_BASE:NM,TICK_MS:3600000,ADMIN_KEY:AK,ALLOW_TIME_TRAVEL:'1'}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());return {cookie,...m,H:{authorization:'Bearer '+m.key}}}
const mk=(a,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:a.H,body:JSON.stringify({currency:'AUD',...o})}).then(async r=>({st:r.status,...await r.json()}));
const post=(a,path,o)=>fetch(G+path,{method:'POST',redirect:'manual',headers:F({cookie:a.cookie,accept:'application/json'}),body:new URLSearchParams(o)});
const dash=(a,q)=>fetch(G+'/dashboard'+q,{headers:{cookie:a.cookie}}).then(r=>r.text());
const hook=(acctId,id,body)=>fetch(`${G}/bank/webhook/${acctId}${id?'/'+id:''}`,{method:'POST',headers:{'x-bank-sig':'sha256='+crypto.createHmac('sha256',WH).update(body).digest('hex')},body});
const NMIC={bank:'nmi',key:'nmikey',mode:'test'};
const CUSTOM=(url)=>({bank:'custom',label:'Bank Two',checkout_url:url,auth_header:'x-api-key',auth_prefix:'',key:'k2',body:'{"amount":"{{amount}}","ref":"{{id}}"}',url_path:'session.link',id_path:'session.id',sig_header:'x-bank-sig',whsec:WH,event_path:'type',pay_id_path:'data.ref',ref_path:'data.pid',paid:'paid.ok',failed:'paid.no',refunded:'refund.ok',mode:'live'});
const ids=async a=>{const t=await dash(a,'?tab=bank');return [...t.matchAll(new RegExp('/bank/webhook/'+a.acct+'(?:/(b_[0-9a-f]+))?','g'))].map(m=>m[1]||'main').filter((v,i,ar)=>ar.indexOf(v)===i)};
// walk the customer through the NMI card page like a browser would
async function payNmi(url,card='4242424242424242'){const pg=await fetch(url,{redirect:'manual'}).then(r=>r.text());const m=pg.match(/action="([^"]+)"/);if(!m||!pg.includes('billing-cc-number'))return {page:pg};
 const r=await fetch(m[1].replace(/&amp;/g,'&'),{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({'billing-first-name':'Ann','billing-last-name':'Lee','billing-cc-number':card,'billing-cc-exp':'1230','billing-cvv':'123','billing-postal':'4000'})});
 const back=r.headers.get('location'),r2=await fetch(back,{redirect:'manual'});return {page:pg,back,st:r2.status,loc:r2.headers.get('location')}}
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 ok((await post(A,'/dashboard/bank/connect',{...NMIC,key:'wrong'})).status===400,'NMI refuses a wrong security key');
 const cn=await post(A,'/dashboard/bank/connect',NMIC).then(r=>r.json());ok(cn.ok,'NMI connected');A.acct=cn.acct;B.acct=(await post(B,'/dashboard/bank/connect',{bank:'manual',instructions:'x'}).then(r=>r.json())).acct;
 ok((await ids(A)).join()==='main','first gateway keeps the old webhook address');
 // 1 simple NMI payment
 let r=await mk(A,{amount:4999,order_id:'N1',email:'n@n.test',name:'Ann Lee'});ok(r.st===200,'session made through NMI');
 const w=await payNmi(r.url);ok(w.page.includes('billing-cc-number')&&w.page.includes(NM+'/form/')&&!w.page.includes('name=card'),'customer gets a card form that posts straight to NMI');
 const s1=[...sess.values()][0];ok(s1.amount==='49.99'&&s1.cur==='AUD'&&s1.order===r.id&&s1.redirect.startsWith(G+'/bank/return/'+A.acct+'/main/'+r.id),'NMI was told the right amount, order and return address');
 ok(w.st===303&&w.loc===`/pay/${r.id}`,'customer comes back to the Velour page');
 ok((await fetch(r.url).then(r=>r.text())).includes('Payment received'),'payment is paid after NMI approves');
 ok((await dash(A,'?tab=customers')).includes('n@n.test'),'customer saved');
 const tk=[...sess.keys()][0];const again=await fetch(`${G}/bank/return/${A.acct}/main/${r.id}?token-id=${tk}`,{redirect:'manual'});ok(again.status===303&&(await fetch(r.url).then(r=>r.text())).includes('Payment received'),'opening the return address twice does nothing twice');
 const rf=await fetch(G+`/v1/payments/${r.id}/refund`,{method:'POST',headers:A.H}).then(r=>r.json());ok(rf.status==='refunded'&&nmiCalls.some(c=>c.type==='refund'&&c.transactionid==='tx_'+r.id),'refund goes to NMI');
 // amount mismatch
 r=await mk(A,{amount:4999,order_id:'N2',email:'m@n.test'});const mm=await payNmi(r.url,'4111111111110000');ok(!(await fetch(r.url).then(r=>r.text())).includes('Payment received'),'NMI reply with the wrong amount is not accepted');
 // 2 add second gateway, cascade on decline
 ok((await post(A,'/dashboard/bank/connect',CUSTOM(BK+'/pay')).then(r=>r.json())).ok,'second gateway added');
 const idl=await ids(A);ok(idl.length===2&&idl[0]==='main'&&/^b_/.test(idl[1]),'second gateway has its own webhook address');const B2=idl[1];
 r=await mk(A,{amount:3000,order_id:'N3',email:'d@d.test'});const dc=await payNmi(r.url,'4000000000000002');
 ok(dc.st===303&&dc.loc===`/pay/${r.id}`,'decline sends customer back to Velour, not to a dead end');
 const nx=await fetch(r.url,{redirect:'manual'});ok(nx.status===302&&nx.headers.get('location').startsWith('https://pay.thebank.test/c/'),'after a decline the customer moves to the next gateway');
 ok((await hook(A.acct,B2,JSON.stringify({type:'paid.ok',data:{ref:r.id,pid:'bp9'}}))).status===200&&(await fetch(r.url).then(r=>r.text())).includes('Payment received'),'second gateway marks it paid with its own webhook address');
 ok((await hook(A.acct,'',JSON.stringify({type:'paid.ok',data:{ref:r.id,pid:'bp9'}}))).status===400,"second gateway's webhook is not accepted on the first gateway's address (different secret)");
 // 3 all gateways decline -> final fail
 await post(A,'/dashboard/bank/disconnect',{id:B2});ok((await ids(A)).length===1,'gateway removed');
 r=await mk(A,{amount:3000,order_id:'N4',email:'f@f.test'});await payNmi(r.url,'4000000000000002');const fl=await fetch(r.url,{redirect:'manual'}).then(r=>r.text());ok(fl.includes('did not go through')&&!fl.includes('Payment received'),'no gateway left: payment fails honestly');
 // 4 value rules
 await post(A,'/dashboard/bank/connect',CUSTOM(BK+'/pay'));const B3=(await ids(A))[1];
 ok((await post(A,'/dashboard/routing/add',{from:'0',to:'100',cur:'ANY',c1:'main'})).status===303,'rule added: orders under 100 go to NMI');
 ok((await post(A,'/dashboard/routing/add',{from:'100',to:'0',cur:'ANY',c1:B3,c2:'main'})).status===303,'rule added: orders from 100 go to Bank Two, then NMI');
 ok((await post(A,'/dashboard/routing/add',{from:'50',to:'10',cur:'ANY',c1:'main'})).status===400,'bad rule refused');
 const small=await mk(A,{amount:2500,order_id:'S1'}),big=await mk(A,{amount:20000,order_id:'B1'});
 ok((await fetch(small.url,{redirect:'manual'}).then(r=>r.text())).includes('billing-cc-number'),'small order goes to NMI');
 ok((await fetch(big.url,{redirect:'manual'})).headers.get('location')?.startsWith('https://pay.thebank.test/'),'large order goes to Bank Two');
 const usd=await mk(A,{amount:20000,currency:'USD',order_id:'U1'});ok((await fetch(usd.url,{redirect:'manual'})).status===302,'rule works in any currency');
 // 5 priority + pause
 await post(A,'/dashboard/routing/delete',{id:(await dash(A,'?tab=bank')).match(/name=id value="(r_\w+)"/)[1]});await post(A,'/dashboard/routing/delete',{id:(await dash(A,'?tab=bank')).match(/name=id value="(r_\w+)"/)[1]});
 await post(A,'/dashboard/bank/move',{id:B3,dir:'up'});const pr=await mk(A,{amount:1500,order_id:'P1'});ok((await fetch(pr.url,{redirect:'manual'})).status===302,'move up: Bank Two is now tried first');
 await post(A,'/dashboard/bank/toggle',{id:B3});const ps=await mk(A,{amount:1500,order_id:'P2'});ok((await fetch(ps.url,{redirect:'manual'}).then(r=>r.text())).includes('billing-cc-number'),'paused gateway is skipped');
 // 5b percentage split
 await post(A,'/dashboard/bank/toggle',{id:B3});await post(A,'/dashboard/bank/weight',{id:'main',w:'0'});await post(A,'/dashboard/bank/weight',{id:B3,w:'100'});
 const w1=await mk(A,{amount:1500,order_id:'W1'});ok((await fetch(w1.url,{redirect:'manual'})).status===302,'share 100% on Bank Two: it goes first');
 await post(A,'/dashboard/bank/weight',{id:'main',w:'50'});await post(A,'/dashboard/bank/weight',{id:B3,w:'50'});let nm=0,bk2=0;
 for(let i=0;i<30;i++){const z=await mk(A,{amount:1500,order_id:'X'+i});const g=await fetch(z.url,{redirect:'manual'});g.status===302?bk2++:nm++}
 ok(nm>3&&bk2>3,'50/50 split uses both gateways ('+nm+'/'+bk2+')');
 await post(A,'/dashboard/bank/weight',{id:'main',w:'0'});await post(A,'/dashboard/bank/weight',{id:B3,w:'0'});
 // 6 create-time cascade
 const C=await acct('c@c.test');await post(C,'/dashboard/bank/connect',CUSTOM('http://localhost:1/x'));await post(C,'/dashboard/bank/connect',{bank:'manual',instructions:'Acct: Maison BSB 123-456'});
 const cc=await mk(C,{amount:2200,order_id:'C1',email:'c@c.test'});ok(cc.st===200&&(await fetch(cc.url).then(r=>r.text())).includes('BSB 123-456'),'first gateway down at start: next gateway takes over');
 // 7 vault subscription
 const D=await acct('d@d.test');await post(D,'/dashboard/bank/connect',NMIC);
 const sb=await mk(D,{amount:1900,mode:'subscription',interval:'month',order_id:'SUB1',email:'s@s.test'});await payNmi(sb.url);
 let subs=await fetch(G+'/v1/subscriptions',{headers:D.H}).then(r=>r.json());ok(subs.length===1&&subs[0].status==='active','subscription created from the NMI saved card');
 ok(!JSON.stringify(subs).includes('4242'),'no card number kept');
 const bill=await fetch(`${G}/v1/admin/bill?admin=${AK}&advance_ms=${40*864e5}`).then(r=>r.json());
 const vs=nmiCalls.filter(c=>c.type==='sale'&&c.customer_vault_id);ok(bill.billed>=1&&vs.length===1&&vs[0].customer_vault_id==='v_'+sb.id&&vs[0].amount==='19.00','renewal charged from the NMI vault');
 subs=await fetch(G+'/v1/subscriptions',{headers:D.H}).then(r=>r.json());ok(subs[0].invoices.length===2&&subs[0].invoices[1].status==='paid','renewal recorded as paid');
 // 8 isolation
 const ab=await mk(A,{amount:2000,order_id:'ISO'});await fetch(ab.url,{redirect:'manual'});const x=await fetch(`${G}/bank/return/${B.acct}/main/${ab.id}?token-id=zz`,{redirect:'manual'});ok(x.status===404,"another account's return address cannot touch my payment");
 ok((await post(B,'/dashboard/bank/toggle',{id:B3})).status===404&&(await ids(A)).length===2,"B cannot change A's gateways");
 ok((await post(B,'/dashboard/bank/disconnect',{id:B3})).status===404,"B cannot remove A's gateway");
 ok(!(await dash(A,'?tab=bank')).includes('nmikey'),'security key never shown');
 const st=await fetch(G+'/status').then(r=>r.text());ok(st.includes('NMI'),'status page mentions NMI');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();nmi.close();bank.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
