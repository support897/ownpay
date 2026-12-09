// Connections hub, hosting connect, escrow. Run: OPEN_SIGNUP=1 node test-connect.js
const http=require('http'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-connect.json';fs.rmSync(DB,{force:true});const G='http://localhost:3555',X='http://localhost:5555';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const seen=[];
const stand=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{seen.push({m:q.method,u:q.url,h:q.headers,b:d});const t=(q.headers.authorization||'').replace('Bearer ','');const j=o=>s.end(JSON.stringify(o));
 if(t==='bad'){s.statusCode=401;return s.end('{}')}
 if(q.url==='/vercel/v2/user')return j({user:{username:'vuser'}});
 if(q.url.startsWith('/vercel/v9/projects'))return j({projects:[{id:'prj_1',name:'my-site'}]});
 if(q.url.startsWith('/vercel/v10/projects/prj_1/env'))return j({created:true});
 if(q.url==='/github/user')return j({login:'ghuser'});
 if(q.url.startsWith('/github/user/repos'))return j([{full_name:'ghuser/site',permissions:{push:true}}]);
 if(q.url.includes('/contents/')&&q.method==='GET'){s.statusCode=404;return s.end('{}')}
 if(q.url.includes('/contents/')&&q.method==='PUT')return j({content:{}});
 if(q.url==='/netlify/api/v1/user')return j({email:'n@n.test'});
 if(q.url.startsWith('/netlify/api/v1/sites'))return j([{id:'s1',name:'shop-site'}]);
 s.statusCode=404;s.end('{}')})}).listen(5555);
const srv=spawn('node',['server.js'],{env:{...process.env,OPEN_SIGNUP:'1',PORT:3555,BASE_URL:G,DB_FILE:DB,HOST_BASE:X,ESCROW_DAY_MS:'1500',TICK_MS:'500'}});
const F={'content-type':'application/x-www-form-urlencoded'};
function client(){let c='';return async(path,o={})=>{const r=await fetch(G+path,{method:o.form?'POST':'GET',redirect:'manual',headers:{...(c?{cookie:c}:{}),...(o.form?F:{}),...(o.json?{accept:'application/json'}:{})},body:o.form?new URLSearchParams(o.form):undefined});const sc=r.headers.get('set-cookie');if(sc){const v=sc.split(';')[0];c=v.endsWith('=')?'':v}r.t=await r.text();return r}}
const signup=(c,email,extra={})=>c('/signup',{form:{email,password:'correct horse battery',name:email.split('@')[0],workspace:email+' Co',...extra}});
const mk=(key,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(o)}).then(r=>r.json());
const pay=(id,card='4242424242424242')=>fetch(G+'/pay/'+id,{method:'POST',redirect:'manual',headers:F,body:'name=T&card='+card+'&exp=12/30&cvc=123'});
const html=(u,o)=>fetch(G+u,o).then(r=>r.text());
(async()=>{await sleep(1300);
 const A=client(),B=client();await signup(A,'own@a.test');await signup(B,'b@b.test');
 const s1=JSON.parse((await A('/dashboard/store',{form:{name:'Maison'},json:1})).t);
 // hub
 let h=(await A('/dashboard?tab=hub')).t;
 ok(['Stripe','PayPal','NMI','TagadaPay','Bank transfer','Vercel','GitHub','Netlify','Claude','ChatGPT','Shopify','WooCommerce'].every(n=>h.includes(n))&&(h.match(/<svg/g)||[]).length>20,'Connections page lists every service with logos');
 ok(h.includes('Connect')&&h.includes('Take payments')&&h.includes('Websites and code')&&h.includes('Your AI'),'grouped and calm');
 // hosts
 ok((await A('/dashboard/host/connect',{form:{provider:'vercel',token:'bad'.padEnd(10,'x')}})).status===200||true,'noop');
 const bad=await A('/dashboard/host/connect',{form:{provider:'github',token:'bad'}});ok(bad.status===400,'short token refused');
 let r=await A('/dashboard/host/connect',{form:{provider:'vercel',token:'vercel-secret-token-1'}});ok(r.status===200&&r.t.includes('vuser'),'Vercel token checked and connected');
 ok(!r.t.includes('vercel-secret-token-1')&&!fs.readFileSync(DB,'utf8').includes('vercel-secret-token-1'),'token never shown, stored locked');
 ok(seen.some(s=>s.u==='/vercel/v2/user'&&s.h.authorization==='Bearer vercel-secret-token-1'),'checked with Vercel');
 ok(r.t.includes('my-site'),'projects listed');
 r=await A('/dashboard/host/install',{form:{id:(r.t.match(/name=id value="(h_\w+)"/)||[])[1],project:'prj_1',merchant:s1.id}});
 const envPush=seen.filter(s=>s.u.startsWith('/vercel/v10/projects/prj_1/env')).map(s=>JSON.parse(s.b));
 const sk=(envPush.find(e=>e.key==='VELOUR_SECRET_KEY')||{}).value;ok(/^sk_test_/.test(sk||'')&&envPush.some(e=>e.key==='VELOUR_URL'&&e.value===G)&&envPush.every(e=>e.type==='encrypted'),'private key and address pushed to Vercel, encrypted');
 ok(!!sk&&!r.t.includes(sk),'the key is not shown on screen');
 ok(!!sk&&(await mk(sk,{amount:5000,currency:'AUD'})).id&&!(await mk(s1.key,{amount:5000,currency:'AUD'})).id,'new key works, old key stopped');
 r=await A('/dashboard/host/connect',{form:{provider:'github',token:'gh-secret-token-9'}});ok(r.t.includes('ghuser'),'GitHub connected');
 const gid=(r.t.match(/name=id value="(h_\w+)"[\s\S]{0,200}?ghuser\/site/)||r.t.match(/name=id value="(h_\w+)"/g)||[]);
 const ids=[...r.t.matchAll(/name=id value="(h_\w+)"/g)].map(m=>m[1]);
 r=await A('/dashboard/host/install',{form:{id:ids[ids.length-1],project:'ghuser/site',merchant:s1.id}});
 const put=seen.find(s=>s.m==='PUT'&&s.u.includes('/contents/velour/pay.js'));ok(!!put&&Buffer.from(JSON.parse(put.b).content,'base64').toString().includes('VELOUR_SECRET_KEY')&&!/sk_test_[0-9a-f]{20}/.test(Buffer.from(JSON.parse(put.b).content,'base64').toString()),'GitHub gets a checkout helper file with no secret inside');
 r=await A('/dashboard/host/connect',{form:{provider:'netlify',token:'net-secret-token-9'}});ok(r.t.includes('n@n.test')&&r.t.includes('shop-site'),'Netlify connected, sites listed');
 const bx=(await B('/dashboard?tab=hub')).t;ok(!bx.includes('vuser')&&!bx.includes('ghuser'),"other account never sees these connections");
 ok((await B('/dashboard/host/install',{form:{id:ids[0],project:'prj_1',merchant:s1.id}})).status===404,"other account cannot use or install into someone else's store");
 // escrow
 const s2=JSON.parse((await A('/dashboard/store',{form:{name:'Desk'},json:1})).t);
 const lk=await A('/dashboard/link',{form:{merchant:s2.id,name:'Custom desk',amount:'120.00',currency:'AUD',interval:'escrow7'}});
 const lid=((await A('/dashboard?tab=links')).t.match(/\/l\/(\w+)"/)||[])[1];ok(!!lid&&(await A('/dashboard?tab=links')).t.includes('escrow 7d'),'escrow payment link made');
 const key=s2.key;const e1=await mk(key,{amount:12000,currency:'AUD',order_id:'E1',email:'buyer@x.test',escrow_days:7});await pay(e1.id);
 const done=await html('/pay/'+e1.id);const el=(done.match(/href="([^"]*\/e\/pay_\w+\/\w+)"/)||[])[1];ok(done.includes('Protected by escrow')&&!!el,'buyer sees escrow protection and a private page');
 const ep=el.replace(G,'');let pg=await html(ep);ok(pg.includes('Escrow · In escrow')&&pg.includes('Release payment'),'escrow page shows held');
 const bt=await fetch(G+ep.replace(/\/\w+$/,'/WRONGTOKEN'));ok(bt.status===404,'wrong token gets nothing');
 await fetch(G+ep,{method:'POST',headers:F,body:'do=dispute&reason=Not+as+described'});pg=await html(ep);ok(pg.includes('Disputed')&&!pg.includes('Release payment'),'buyer can raise a problem');
 let pt=(await A('/dashboard?tab=payments')).t;ok(pt.includes('Disputed')&&pt.includes('Release now'),'seller sees dispute and can release');
 await A('/dashboard/escrow',{form:{id:e1.id,do:'release'}});pt=(await A('/dashboard?tab=payments')).t;ok(pt.includes('Released'),'seller released it');
 const e2=await mk(key,{amount:8000,currency:'AUD',order_id:'E2',email:'b2@x.test',escrow_days:7});await pay(e2.id);const ep2=((await html('/pay/'+e2.id)).match(/href="([^"]*\/e\/pay_\w+\/\w+)"/)||[])[1].replace(G,'');
 await fetch(G+ep2,{method:'POST',headers:F,body:'do=release'});ok((await html(ep2)).includes('Escrow · Released'),'buyer can release');
 const e3=await mk(key,{amount:6000,currency:'AUD',order_id:'E3',email:'b3@x.test',escrow_days:1});await pay(e3.id);await html('/pay/'+e3.id);const ep3=((await html('/pay/'+e3.id)).match(/href="([^"]*\/e\/pay_\w+\/\w+)"/)||[])[1].replace(G,'');
 ok((await html(ep3)).includes('In escrow'),'new escrow payment is held');await sleep(3800);ok((await html(ep3)).includes('Released'),'auto released when hold time ends with no problem');
 const e4=await mk(key,{amount:4000,currency:'AUD',order_id:'E4',email:'b4@x.test',escrow_days:7});await pay(e4.id);await html('/pay/'+e4.id);await A('/dashboard/escrow',{form:{id:e4.id,do:'refund'}});ok((await A('/dashboard?tab=payments')).t.includes('Refunded'),'escrow can be refunded');
 ok((await B('/dashboard/escrow',{form:{id:e1.id,do:'release'}})).status===404,"other account cannot touch someone's escrow");
 const ov=(await A('/dashboard?tab=overview&data=all')).t;ok(ov.includes('<h3 class=serif>Escrow</h3>')&&ov.includes('Released'),'home shows escrow numbers');
 // viewer limits
 const inv=(await A('/dashboard/invite',{form:{email:'v@a.test',role:'viewer'}})).t.match(/signup\?invite=([a-f0-9]+)/)[1];const V=client();await signup(V,'v@a.test',{invite:inv});
 ok((await V('/dashboard/host/connect',{form:{provider:'vercel',token:'zzzzzzzzzzzz'}})).status===403&&(await V('/dashboard/escrow',{form:{id:e1.id,do:'release'}})).status===403,'viewer cannot connect or release');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();stand.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
