// Tax, fraud, customers, currencies, links, CSV, encryption, isolation. Run: node test-extras.js
const {spawn}=require('child_process'),fs=require('fs'),lib=require('./lib');
const DB='/tmp/ownpay-ex.json';fs.rmSync(DB,{force:true});const G='http://localhost:3444';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3444,BASE_URL:G,DB_FILE:DB,TICK_MS:3600000}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Shop'}).then(r=>r.json());return {cookie,...m,H:{authorization:'Bearer '+m.key}}}
const sess=(a,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:a.H,body:JSON.stringify({currency:'AUD',...o})}).then(async r=>({st:r.status,...await r.json()}));
const pay=(id,card='4242424242424242',extra='')=>fetch(G+'/pay/'+id,{method:'POST',redirect:'manual',headers:F(),body:`card=${card}&exp=12+%2F+30&cvc=123&name=Jo${extra}`});
const dash=(a,q)=>fetch(G+'/dashboard'+q,{headers:{cookie:a.cookie}});
const settings=(a,o)=>fetch(G+'/dashboard/store/settings',{method:'POST',headers:F({cookie:a.cookie}),body:new URLSearchParams({id:a.id,...o})});
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 // lib
 ok(lib.CURRENCIES.length>=150,'160ish currencies: '+lib.CURRENCIES.length);ok(lib.JURISDICTIONS>=45,'tax regions: '+lib.JURISDICTIONS);
 ok(lib.toMinor('1500','JPY')===1500&&lib.toMinor('1.234','KWD')===1234&&lib.toMinor('12.34','USD')===1234,'zero, three and two decimal currencies');
 ok(lib.dec(lib.enc('sk_live_abc'))==='sk_live_abc'&&!lib.enc('sk_live_abc').includes('sk_live'),'saved keys are scrambled and unscramble');
 ok(lib.csv([['=cmd()','a,b']])==="'=cmd(),\"a,b\"",'CSV blocks spreadsheet formula tricks');
 // tax
 let r=await sess(A,{amount:10000,order_id:'1',email:'x@x.test'});ok(r.total===10000&&r.tax===0,'tax off by default');
 await settings(A,{tax_mode:'exclusive',tax_home:'AU'});r=await sess(A,{amount:10000,order_id:'2',email:'x@x.test'});ok(r.total===11000&&r.tax===1000,'AU 10% added on top');
 r=await sess(A,{amount:10000,order_id:'3',country:'DE'});ok(r.tax===1900,'German 19% by customer country');
 await settings(A,{tax_mode:'exclusive',tax_home:'AU',tax_rates:'US-CA=7.25'});r=await sess(A,{amount:10000,country:'US',state:'CA'});ok(r.tax===725,'your own state rate wins');
 await settings(A,{tax_mode:'inclusive',tax_home:'AU'});r=await sess(A,{amount:11000});ok(r.total===11000&&r.tax===1000&&r.subtotal===10000,'tax already inside the price');
 ok(!(await dash(B,'?tab=connect').then(r=>r.text())).includes('value="AU"'),"B does not see A's tax settings");
 // currency
 await settings(A,{tax_mode:'off'});r=await sess(A,{amount:1500,currency:'JPY',order_id:'jp'});ok(r.st===200&&r.total===1500,'JPY has no decimals');
 const pg=await fetch(r.url).then(r=>r.text());ok(/JPY|¥/.test(pg)&&pg.includes('1,500'),'checkout shows yen correctly');
 ok((await sess(A,{amount:1000,currency:'ZZZ'})).st===400,'fake currency refused');
 // customers
 r=await sess(A,{amount:5000,order_id:'c1',email:'Jane@Shop.test'});ok((await pay(r.id)).status===303,'paid');
 r=await sess(A,{amount:2500,order_id:'c2',email:'jane@shop.test'});await pay(r.id);
 let d=await dash(A,'?tab=customers').then(r=>r.text());ok(d.includes('jane@shop.test')&&!d.includes('Jane@Shop'),'customer saved once, email lower-cased');
 const cid=(d.match(/customer\?id=([^"]+)"/)||[])[1];const cd=await dash(A,'/customer?id='+cid);const ct=await cd.text();ok(cd.status===200&&/2<\/b>/.test(ct),'customer page: 2 orders');
 ok((await dash(B,'/customer?id='+cid)).status===404,"B cannot open A's customer");
 ok(!(await dash(B,'?tab=customers').then(r=>r.text())).includes('jane@shop.test'),"B's customer list is empty");
 // exports
 const ex=await dash(A,'/export?type=payments');const et=await ex.text();ok(ex.status===200&&/text\/csv/.test(ex.headers.get('content-type'))&&et.includes('jane@shop.test'),'payments CSV downloads');
 ok(!(await dash(B,'/export?type=payments').then(r=>r.text())).includes('jane@shop.test'),"B's CSV has none of A's data");
 // fraud
 await settings(A,{blocked:'XX',max_amount:'1000',velocity:'6'});
 ok((await sess(A,{amount:100,country:'XX'})).st===403,'blocked country refused');
 ok((await sess(A,{amount:200000})).st===403,'above your limit refused');
 await settings(A,{velocity:'6'});
 for(let i=0;i<3;i++){const p=await sess(A,{amount:500,order_id:'f'+i});await pay(p.id,'4000000000000002')}
 const p4=await sess(A,{amount:500,order_id:'f4'});const rp=await pay(p4.id);ok(rp.status===429,'card testing: 4th try blocked after 3 declines');
 ok(!(await fetch(G+'/pay/'+p4.id).then(r=>r.text())).includes('Payment received'),'blocked payment not taken');
 // links
 let l=await fetch(G+'/dashboard/link',{method:'POST',redirect:'manual',headers:F({cookie:A.cookie}),body:`merchant=${A.id}&name=Tea+box&amount=19.00&currency=EUR&interval=`});ok(l.status===303,'link created');
 d=await dash(A,'?tab=links').then(r=>r.text());const lid=(d.match(/\/l\/(\w+)"/)||[])[1];ok(!!lid,'link listed');
 const lp=await fetch(G+'/l/'+lid).then(r=>r.text());ok(lp.includes('Tea box')&&lp.includes('19'),'public link page loads');
 const lr=await fetch(G+'/l/'+lid,{method:'POST',redirect:'manual',headers:F(),body:'email=buyer%40x.test&name=B&country=DE'});ok(lr.status===303&&/\/pay\/pay_/.test(lr.headers.get('location')),'link -> checkout');
 await fetch(G+'/dashboard/link/toggle',{method:'POST',redirect:'manual',headers:F({cookie:B.cookie}),body:'id='+lid});ok((await fetch(G+'/l/'+lid)).status===200,"B cannot switch off A's link");
 await fetch(G+'/dashboard/link/toggle',{method:'POST',redirect:'manual',headers:F({cookie:A.cookie}),body:'id='+lid});ok((await fetch(G+'/l/'+lid)).status===404,'turned-off link stops working');
 // all tabs render, no test-mode wording, honest bank status
 for(const t of ['overview','payments','customers','subscriptions','links','connect','bank','team']){const x=await dash(A,'?tab='+t);const tx=await x.text();ok(x.status===200&&!/test mode/i.test(tx),'tab '+t+' renders, no "test mode" wording')}
 ok((await dash(A,'?tab=overview').then(r=>r.text())).includes('No bank connected'),'overview says honestly: no bank yet');
 ok(!/test mode/i.test(await fetch(G+'/').then(r=>r.text())),'landing page has no "test mode" wording');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
