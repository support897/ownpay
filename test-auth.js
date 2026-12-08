// Password reset by code, show/hide password, invite email, home, brand, phone layout. Stand-in email service. Run: node test-auth.js
const http=require('http'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-auth.json';fs.rmSync(DB,{force:true});const G='http://localhost:3558',RS='http://localhost:5890';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const mails=[];
const rs=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{if(q.headers.authorization!=='Bearer rk'){s.statusCode=401;return s.end('{}')}mails.push(JSON.parse(d));s.end('{"id":"m1"}')})}).listen(5890);
const run=(env)=>spawn('node',['server.js'],{env:{...process.env,PORT:3558,BASE_URL:G,DB_FILE:DB,TICK_MS:3600000,...env}});
let srv=run({RESEND_API_KEY:'rk',RESEND_BASE:RS});
const F={'content-type':'application/x-www-form-urlencoded'};
const P=(path,o,h={})=>fetch(G+path,{method:'POST',redirect:'manual',headers:{...F,...h},body:new URLSearchParams(o)});
const code=()=>{const m=mails[mails.length-1];return m&&(m.text.match(/code is (\d{6})/)||[])[1]};
(async()=>{await sleep(1300);
 const home=await fetch(G+'/').then(r=>r.text());ok(home.includes('Take large payments')&&home.includes('name=viewport')&&home.includes('id=c1')&&home.includes('@media(max-width:720px)'),'luxury home page, phone-ready, with fee calculator');
 ok(!/test mode/i.test(home),'home has no "test mode" wording');
 const lg=await fetch(G+'/login').then(r=>r.text());ok(lg.includes('Forgot password?')&&lg.includes("input[type=password]"),'login has forgot link and show/hide password');
 const br=await fetch(G+'/brand').then(r=>r.text());ok(br.includes('Seal')&&br.includes('Velvet V')&&br.includes('Arch')&&br.includes('Thread'),'brand page shows the four logos');
 const sv=await fetch(G+'/brand/seal.svg');ok(sv.status===200&&sv.headers.get('content-type')==='image/svg+xml'&&(await sv.text()).startsWith('<svg'),'logo downloads as SVG');ok((await fetch(G+'/brand/nope.svg')).status===404,'unknown logo is 404');
 const su=await P('/signup',{email:'a@a.test',password:'correct horse battery',name:'Ann',workspace:'A'});const ck=su.headers.get('set-cookie').split(';')[0];ok(su.status===303,'signup');
 const dash=await fetch(G+'/dashboard',{headers:{cookie:ck}}).then(r=>r.text());ok(dash.includes('.tabs{position:fixed'),'dashboard has phone layout with bottom menu');
 const bank=await fetch(G+'/dashboard?tab=bank',{headers:{cookie:ck}}).then(r=>r.text());ok(bank.includes('gwpick')&&bank.includes('stepper'),'bank setup is step by step');
 // forgot
 ok((await fetch(G+'/forgot').then(r=>r.text())).includes('Send my code'),'forgot page');
 let r=await P('/forgot',{email:'nobody@x.test'});ok(r.status===303&&r.headers.get('location').startsWith('/reset')&&mails.length===0,'unknown email: same answer, no email sent');
 r=await P('/forgot',{email:'a@a.test'});ok(r.status===303&&mails.length===1&&mails[0].to[0]==='a@a.test'&&/^\d{6}$/.test(code()),'known email: 6-digit code emailed');
 ok(mails[0].html.includes('VELOUR'),'email is branded');
 const c1=code();
 r=await P('/reset',{email:'a@a.test',code:'000000',password:'a brand new password'});ok(r.status===400,'wrong code refused');
 r=await P('/reset',{email:'a@a.test',code:c1,password:'short'});ok(r.status===400,'short password refused');
 r=await P('/reset',{email:'a@a.test',code:c1,password:'a brand new password'});ok(r.status===303&&r.headers.get('location')==='/login?reset=1','right code: password changed');
 ok((await fetch(G+'/login?reset=1').then(r=>r.text())).includes('Password changed'),'login shows success note');
 ok((await P('/reset',{email:'a@a.test',code:c1,password:'another password here'})).status===400,'code works only once');
 ok((await P('/login',{email:'a@a.test',password:'correct horse battery'})).status===401,'old password no longer works');
 const li=await P('/login',{email:'a@a.test',password:'a brand new password'});ok(li.status===303&&li.headers.get('set-cookie'),'new password works');
 ok((await fetch(G+'/dashboard',{headers:{cookie:ck},redirect:'manual'})).status===401,'old logged-in session is signed out after a reset');
 // too many wrong codes burns the code
 await P('/forgot',{email:'a@a.test'});const c2=code();for(let i=0;i<5;i++)await P('/reset',{email:'a@a.test',code:'111111',password:'a brand new password'});
 ok((await P('/reset',{email:'a@a.test',code:c2,password:'a brand new password'})).status===400,'5 wrong tries burn the code');
 // invite email
 const ck2=li.headers.get('set-cookie').split(';')[0];
 const iv=await fetch(G+'/dashboard/invite',{method:'POST',headers:{...F,cookie:ck2},body:new URLSearchParams({email:'new@x.test',role:'viewer'})}).then(r=>r.text());
 const im=mails.find(m=>m.to[0]==='new@x.test');ok(im&&im.text.includes('/signup?invite=')&&iv.includes('Invite emailed'),'invite is emailed with a join link');
 // pay button
 const mer=await fetch(G+'/dashboard/store',{method:'POST',headers:{...F,cookie:ck2,accept:'application/json'},body:'name=Shop'}).then(r=>r.json());
 await fetch(G+'/dashboard/link',{method:'POST',headers:{...F,cookie:ck2},redirect:'manual',body:new URLSearchParams({merchant:mer.id,name:'Painting',amount:'12000.00',currency:'USD'})});
 const lk=await fetch(G+'/dashboard?tab=links',{headers:{cookie:ck2}}).then(r=>r.text());ok(lk.includes('Copy button code')&&lk.includes('Pay securely'),'links tab has pay-button code for any website');
 // email off
 srv.kill();await sleep(600);fs.rmSync(DB,{force:true});srv=run({});await sleep(1300);
 await P('/signup',{email:'b@b.test',password:'correct horse battery',name:'B',workspace:'B'});r=await P('/forgot',{email:'b@b.test'});
 ok(r.status===503&&(await r.text()).includes('not switched on'),'email not set up: says so honestly');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();rs.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
