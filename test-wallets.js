// Apple Pay / Google Pay plumbing: wallets stay hidden until the gateway says they are on; NMI wallet charge; Apple file hosting. Stand-in gateways. Run: node test-wallets.js
const http=require('http'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-wallets.json';fs.rmSync(DB,{force:true});const G='http://localhost:3559',TG='http://localhost:5891',NM='http://localhost:5892';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let walletsOn=false;const nmiCalls=[];
const tg=http.createServer((q,s)=>{s.setHeader('content-type','application/json');if(q.headers.authorization!=='Bearer tkey'){s.statusCode=401;return s.end('{}')}
 if(q.url.endsWith('/auth/test'))return s.end('{"ok":true}');
 if(q.url.includes('/stores/store_1/payment-setup'))return s.end(JSON.stringify({storeId:'store_1',config:walletsOn?{apple_pay:{enabled:true,method:'apple_pay',provider:'apple_pay',metadata:{}},google_pay:{enabled:true,method:'google_pay',provider:'google_pay'}}:{card:{enabled:true,method:'card',provider:'tagada'}}}));
 s.statusCode=404;s.end('{}')}).listen(5891);
const nmi=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{if(q.url==='/api/transact.php'){const f=Object.fromEntries(new URLSearchParams(d));nmiCalls.push(f);const R=(r,t)=>s.end(new URLSearchParams({response:r,responsetext:t,transactionid:'tx_'+f.orderid}).toString());
 if(f.security_key!=='nmikey')return R('3','Authentication Failed');if(f.type==='validate')return R('1','OK');if(f.type==='sale'&&f.payment_token)return f.payment_token==='bad'?R('2','DECLINE'):R('1','SUCCESS');return R('3','?')}
 if(q.url==='/api/v2/three-step'&&d.includes('<sale>'))return s.end('<response><result>1</result><form-url>'+NM+'/form/x</form-url></response>');s.statusCode=404;s.end('')})}).listen(5892);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3559,BASE_URL:G,DB_FILE:DB,TAGADA_BASE:TG,NMI_BASE:NM,TICK_MS:3600000}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());return {cookie,...m,H:{authorization:'Bearer '+m.key}}}
const mk=(a,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:a.H,body:JSON.stringify({currency:'AUD',...o})}).then(async r=>({st:r.status,...await r.json()}));
const post=(a,path,o)=>fetch(G+path,{method:'POST',redirect:'manual',headers:F({cookie:a.cookie,accept:'application/json'}),body:new URLSearchParams(o)});
const jp=(url,b)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(async r=>({st:r.status,...await r.json()}));
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 // Tagada wallets
 const cn=await post(A,'/dashboard/bank/connect',{bank:'tagada',key:'tkey',store_id:'store_1',gmid:'BCR2DN4T',country:'au',mode:'test'}).then(r=>r.json());ok(cn.ok,'TagadaPay connected with Google merchant ID and country');A.acct=cn.acct;
 let r=await mk(A,{amount:4999,order_id:'W1',email:'w@w.test'});
 let w=await fetch(`${G}/pay/${r.id}/wallets`).then(r=>r.json());ok(w.apple===null&&w.google===null,'wallets hidden while TagadaPay has them off');
 walletsOn=true;w=await fetch(`${G}/pay/${r.id}/wallets`).then(r=>r.json());ok(w.apple&&w.google&&w.google.gmid==='BCR2DN4T'&&w.country==='AU'&&w.amount===4999&&w.currency==='AUD','wallets appear when TagadaPay turns them on, with merchant ID and amount');
 const pg=await fetch(r.url).then(r=>r.text());ok(pg.includes('TagadaWallets')&&pg.includes('id=wl'),'card page has the wallet area');
 ok((await fetch(`${G}/pay/pay_nonexistent/wallets`).then(r=>r.json())).apple===null,'unknown payment shows no wallets');
 // NMI wallets
 const nc=await post(B,'/dashboard/bank/connect',{bank:'nmi',key:'nmikey',tokkey:'PUBKEY-123',country:'au',mode:'test'}).then(r=>r.json());ok(nc.ok,'NMI connected with public tokenization key');B.acct=nc.acct;
 let p=await mk(B,{amount:2500,order_id:'N1',email:'n@n.test'});const np=await fetch(p.url).then(r=>r.text());
 ok(np.includes('secure.nmi.com/token/Collect.js')&&np.includes('data-tokenization-key="PUBKEY-123"')&&np.includes('data-price="25.00"')&&np.includes('data-currency="AUD"')&&np.includes('data-country="AU"'),'NMI page loads Collect.js with the right amount, currency and key');
 ok(!np.includes('nmikey'),'security key never on the page');
 const bad=await jp(`${G}/pay/${p.id}/nmiwallet`,{token:'bad'});ok(bad.status==='pending'||bad.status==='failed'?bad.error:false,'declined wallet shows a reason');
 p=await mk(B,{amount:2500,order_id:'N2',email:'n2@n.test'});
 const okp=await jp(`${G}/pay/${p.id}/nmiwallet`,{token:'tok_wallet'});const sale=nmiCalls.filter(c=>c.payment_token==='tok_wallet')[0];
 ok(okp.status==='paid'&&sale&&sale.amount==='25.00'&&sale.currency==='AUD'&&sale.orderid===p.id,'wallet token charged once through NMI with the right amount');
 ok((await fetch(p.url).then(r=>r.text())).includes('Payment received'),'payment shows paid');
 ok((await jp(`${G}/pay/${p.id}/nmiwallet`,{token:'tok_wallet'})).st===409,'a paid payment cannot be charged again');
 const np2=await mk(B,{amount:2500,mode:'subscription',interval:'month',order_id:'N3',email:'s@s.test'});ok(!(await fetch(np2.url).then(r=>r.text())).includes('Collect.js'),'no wallet button on subscriptions with NMI');
 ok((await jp(`${G}/pay/${r.id}/nmiwallet`,{token:'x'})).st===409,"another gateway's payment refuses an NMI wallet token");
 // Apple file
 ok((await fetch(G+'/.well-known/apple-developer-merchantid-domain-association')).status===404,'no Apple file yet: 404');
 ok((await post(B,'/dashboard/wallet/applefile',{content:'APPLE-FILE-B'})).status===200,'owner saves Apple file');
 const af=await fetch(G+'/.well-known/apple-developer-merchantid-domain-association');ok(af.status===200&&(await af.text())==='APPLE-FILE-B','Apple file is served at the right path');
 const ax=await post(A,'/dashboard/wallet/applefile',{content:'APPLE-FILE-A'});ok(ax.status===400&&(await (await fetch(G+'/.well-known/apple-developer-merchantid-domain-association')).text())==='APPLE-FILE-B',"another account cannot overwrite the address's file");
 ok((await fetch(G+'/dashboard/wallet/applefile',{method:'POST'})).status===401,'signed-out visitors cannot save the file');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();tg.close();nmi.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
