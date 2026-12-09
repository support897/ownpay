// Shopify custom-app bridge against a stand-in Shopify. Run: node test-shopify-bridge.js
const http=require('http'),crypto=require('crypto'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-shop.json';fs.rmSync(DB,{force:true});const G='http://localhost:3777',SH='http://localhost:5888';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const calls=[];let failMark=0;
const shop=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{const b=JSON.parse(d||'{}');calls.push({tok:q.headers['x-shopify-access-token'],q:b.query,v:b.variables,url:q.url});s.setHeader('content-type','application/json');
 if(/oauth\/access_token/.test(q.url))return s.end(JSON.stringify(b.client_secret==='wrong'?{}:{access_token:'tok_'+(b.grant_type||'code'),expires_in:86400}));
 if(q.headers['x-shopify-access-token']==='bad'){s.statusCode=401;return s.end('{}')}
 if(/orderMarkAsPaid/.test(b.query)){if(failMark>0){failMark--;return s.end(JSON.stringify({data:{orderMarkAsPaid:{order:null,userErrors:[{message:'temporary trouble'}]}}}))}return s.end(JSON.stringify({data:{orderMarkAsPaid:{order:{id:b.variables.i.id},userErrors:[]}}}))}
 if(/webhookSubscriptionCreate/.test(b.query))return s.end(JSON.stringify({data:{webhookSubscriptionCreate:{webhookSubscription:{id:'gid://wh/1'},userErrors:[]}}}));
 if(/orderUpdate/.test(b.query))return s.end(JSON.stringify({data:{orderUpdate:{userErrors:[]}}}));
 s.end(JSON.stringify({data:{shop:{name:'Maison Test'}}}))})}).listen(5888);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3777,BASE_URL:G,DB_FILE:DB,SHOPIFY_BASE:SH,SHOPIFY_RETRY_MS:'500',TICK_MS:700}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());return {cookie,...m}}
const post=(a,path,o)=>fetch(G+path,{method:'POST',redirect:'manual',headers:F({cookie:a.cookie,accept:'application/json'}),body:new URLSearchParams(o)});
const SEC='shpss_secret_1';const METHOD='Card or bank, secure link';
const order=(n,o={})=>JSON.stringify({id:1000+n,admin_graphql_api_id:'gid://shopify/Order/'+(1000+n),name:'#'+(1000+n),total_price:'49.00',currency:'AUD',email:'Buyer@x.test',financial_status:'pending',payment_gateway_names:[METHOD],billing_address:{name:'B Uyer',country_code:'AU'},...o});
const wh=(mid,body,secret=SEC,id='w'+Math.random())=>fetch(G+'/shopify/hook/'+mid,{method:'POST',headers:{'x-shopify-hmac-sha256':crypto.createHmac('sha256',secret).update(body).digest('base64'),'x-shopify-webhook-id':id,'x-shopify-topic':'orders/create'},body});
const lookup=(mid,order,email)=>fetch(G+'/s/'+mid,{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({order,email})});
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 ok((await post(A,'/dashboard/shopify/connect',{id:A.id,shop:'x.myshopify.com',token:'shpat_1',secret:SEC,method:METHOD})).status===200,'connect works without a bank (order handling still blocked below)');
 await post(A,'/dashboard/shopify/disconnect',{id:A.id});
 ok((await post(A,'/dashboard/shopify/connect',{id:A.id,shop:'x.myshopify.com',token:'bad',secret:SEC})).status===400,'bad token refused with a clear message');
 await post(A,'/dashboard/bank/connect',{bank:'manual',instructions:'Acct Maison BSB 123-456 No 99887766'});
 const cn=await post(A,'/dashboard/shopify/connect',{id:A.id,shop:'https://Maison.myshopify.com/',token:'shpat_good',secret:SEC,method:METHOD});ok(cn.status===200,'Shopify connected');
 ok(calls.some(c=>/webhookSubscriptionCreate/.test(c.q)&&c.v.u===G+'/shopify/hook/'+A.id&&c.tok==='shpat_good'),'Velour registered the order webhook itself');
 const dtxt=await fetch(G+'/dashboard?tab=connect',{headers:{cookie:A.cookie}}).then(r=>r.text());ok(dtxt.includes('/s/'+A.id)&&!dtxt.includes('shpat_good')&&!dtxt.includes(SEC),'instructions shown, secrets never shown');
 // webhooks
 ok((await wh(A.id,order(1),'wrong')).status===401,'wrong signature rejected');
 ok(await (await wh(A.id,order(2,{payment_gateway_names:['Cash on Delivery']}))).text()==='ignored','other payment methods ignored');
 ok(await (await wh(A.id,order(3,{financial_status:'paid'}))).text()==='ignored','already-paid orders ignored');
 const w1=await wh(A.id,order(1),SEC,'dupe-1');ok(await w1.text()==='ok','order turned into a Velour payment');
 ok(calls.some(c=>/orderUpdate/.test(c.q)&&c.v.i.id==='gid://shopify/Order/1001'&&/\/pay\/pay_/.test(c.v.i.note)),'pay link written on the Shopify order');
 ok(await (await wh(A.id,order(1),SEC,'dupe-1')).text()==='dup'&&await (await wh(A.id,order(1),SEC,'other-id')).text()==='dup','repeat delivery makes no second payment');
 // lookup
 ok((await lookup(A.id,'#1001','wrong@x.test')).status===404,'wrong email cannot find the order');
 ok((await lookup(A.id,'9999','buyer@x.test')).status===404,'unknown order not found');
 const lf=await lookup(A.id,'1001','buyer@x.test');const loc=lf.headers.get('location')||'';ok(lf.status===303&&/^\/pay\/pay_/.test(loc),'customer finds order by number + email');
 const pg=await fetch(G+loc).then(r=>r.text());ok(pg.includes('BSB 123-456')&&pg.includes('49.00'),'pay page shows the right amount and bank details');
 const pm=calls.filter(c=>/orderMarkAsPaid/.test(c.q)).length;
 ok((await post(B,'/dashboard/payment/paid',{id:loc.split('/').pop()})).status!==200||calls.filter(c=>/orderMarkAsPaid/.test(c.q)).length===pm,"another account cannot mark A's payment paid");
 failMark=1;await post(A,'/dashboard/payment/paid',{id:loc.split('/').pop()});
 await sleep(2500);ok(calls.filter(c=>/orderMarkAsPaid/.test(c.q)).length>=pm+2,'if Shopify fails, Velour retries by itself');
 ok(calls.some(c=>/orderMarkAsPaid/.test(c.q)&&c.v.i.id==='gid://shopify/Order/1001'),'order marked Paid in Shopify');
 ok((await lookup(A.id,'1001','buyer@x.test').then(r=>r.text())).includes('already paid'),'paid order shows as paid to the customer');
 // isolation
 await post(B,'/dashboard/bank/connect',{bank:'manual',instructions:'B bank'});await post(B,'/dashboard/shopify/connect',{id:B.id,shop:'b.myshopify.com',token:'shpat_b',secret:'bsecret',method:METHOD});
 ok((await wh(A.id,order(5),'bsecret')).status===401,"B's secret cannot send orders to A");
 ok((await wh(B.id,order(5),SEC)).status===401,"A's secret cannot send orders to B");
 ok((await lookup(B.id,'1001','buyer@x.test')).status===404,"B's order page cannot see A's orders");
 // no bank -> practice pay link only, never marked paid
 const C=await acct('c@c.test');await post(C,'/dashboard/shopify/connect',{id:C.id,shop:'c.myshopify.com',token:'shpat_c',secret:'csecret',method:METHOD});
 ok(await (await wh(C.id,order(7),'csecret')).text()==='ok'&&(await lookup(C.id,'1007','buyer@x.test')).status===303,'no bank: a practice pay link is made (the bug is fixed)');
 ok(calls.some(c=>/orderUpdate/.test(c.q)&&/PRACTICE/.test(JSON.stringify(c.v))),'note on the order says practice');
 ok(!calls.some(c=>/orderMarkAsPaid/.test(c.q)&&/1007/.test(JSON.stringify(c.v))),'practice payment never marks the order paid');
 // Client ID + secret: Velour gets its own token
 const D=await acct('d@d.test');ok((await post(D,'/dashboard/shopify/connect',{id:D.id,shop:'d.myshopify.com',client_id:'cid',client_secret:'wrong'})).status===400,'wrong client secret refused');
 ok((await post(D,'/dashboard/shopify/connect',{id:D.id,shop:'d.myshopify.com',client_id:'cid',client_secret:'dsecret'})).status===200,'connects with Client ID + secret');
 ok(calls.some(c=>/webhookSubscriptionCreate/.test(c.q)&&c.tok==='tok_client_credentials'),'Velour used a token it fetched itself');
 ok(await (await wh(D.id,order(8,{payment_gateway_names:['Velour']}),'dsecret')).text()==='ok','webhook signed with the client secret works, default method name is Velour');
 // custom checkout look
 await post(D,'/dashboard/store/brand',{id:D.id,color:'#112233',message:'Thanks for shopping',button:'Complete',return_url:'https://shop.test/thanks',logo:'javascript:alert(1)'});
 const pl=await fetch(G+'/s/'+D.id,{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({order:'1008',email:'buyer@x.test'})}),pgx=await fetch(G+(pl.headers.get('location')||'/s/'+D.id)).then(r=>r.text());
 ok(pgx.includes('--forest:#112233')&&pgx.includes('Thanks for shopping')&&pgx.includes('Complete')&&!pgx.includes('javascript:'),'store color, message, button word applied; bad logo link dropped');
 // one-click connect
 const oc=await post(D,'/dashboard/shopify/oauth',{id:D.id,shop:'d'});ok(oc.status===400,'one-click says clearly when it is not switched on');
 ok((await fetch(G+'/s/'+A.id.replace(/.$/,'z'))).status===404,'unknown store page is 404');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();shop.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
