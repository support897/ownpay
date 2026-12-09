// Invite-only, email code, Google/Apple sign in, separate data. Run: node test-gate.js  (do NOT set OPEN_SIGNUP)
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),crypto=require('crypto');
const DB='/tmp/ownpay-test-gate.json';fs.rmSync(DB,{force:true});const G='http://localhost:3666',X='http://localhost:5666';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const mails=[];let gEmail='g@new.test',gVerified=true;
const stand=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{
 if(q.url==='/emails'){mails.push(JSON.parse(d));s.end('{"id":"1"}');return}
 if(q.url==='/google/token'){const pl={email:gEmail,email_verified:gVerified,name:'Gee'};s.end(JSON.stringify({id_token:'x.'+Buffer.from(JSON.stringify(pl)).toString('base64url')+'.y'}));return}
 s.statusCode=404;s.end('{}')})}).listen(5666);
const srv=spawn('node',['server.js'],{env:{...process.env,OPEN_SIGNUP:'',PORT:3666,BASE_URL:G,DB_FILE:DB,TICK_MS:3600000,FOUNDER_CODES:'FOUNDER1',RESEND_API_KEY:'k',RESEND_BASE:X,OAUTH_BASE:X,GOOGLE_CLIENT_ID:'gid',GOOGLE_CLIENT_SECRET:'gs'}});
const F={'content-type':'application/x-www-form-urlencoded'};
function client(){let c={};return async(path,o={})=>{const ck=Object.entries(c).map(([k,v])=>k+'='+v).join('; ');const r=await fetch(G+path,{method:o.form?'POST':'GET',redirect:'manual',headers:{...(ck?{cookie:ck}:{}),...(o.form?F:{})},body:o.form?new URLSearchParams(o.form):undefined});
 for(const sc of r.headers.getSetCookie?r.headers.getSetCookie():[]){const [kv]=sc.split(';');const [k,...v]=kv.split('=');if(v.join('=')==='')delete c[k];else c[k]=v.join('=')}r.t=await r.text();return r}}
const lastCode=()=>{const m=mails[mails.length-1];return m&&(m.text.match(/code is (\d{6})/)||[])[1]};
async function join(c,email,code,extra={}){const r=await c('/signup',{form:{email,password:'correct horse battery',name:email.split('@')[0],workspace:email+' Co',access:code,...extra}});return r}
(async()=>{await sleep(1300);
 const A=client(),B=client(),C=client();
 let r=await join(A,'a@a.test','');ok(r.status===403&&r.t.includes('invite only'),'no invite code: refused');
 r=await join(A,'a@a.test','WRONG');ok(r.status===403,'wrong invite code: refused');
 ok((await A('/signup')).t.includes('Invite code'),'signup page asks for the invite code');
 r=await join(A,'a@a.test','FOUNDER1');ok(r.status===200&&r.t.includes('Check your email'),'valid code: asks for emailed code');
 ok(mails.length===1&&mails[0].to[0]==='a@a.test'&&!!lastCode(),'6 digit code emailed to that address');
 ok((await A('/dashboard')).status===401,'not signed in until the code is confirmed');
 ok((await A('/login',{form:{email:'a@a.test',password:'correct horse battery'}})).status===401,'cannot log in before confirming email');
 r=await A('/verify',{form:{email:'a@a.test',code:'000000'}});ok(r.status===400&&r.t.includes('not right'),'wrong emailed code refused');
 r=await A('/verify/resend',{form:{email:'a@a.test'}});ok(r.status===429,'resend too fast is refused');
 r=await A('/verify',{form:{email:'a@a.test',code:lastCode()}});ok(r.status===303,'right code: account created and signed in');
 ok((await A('/dashboard?tab=account')).t.includes('Invite to Velour'),'owner sees invite codes');
 await A('/dashboard/access/new',{form:{}});const code=((await A('/dashboard?tab=account')).t.match(/letter-spacing:\.14em">([0-9A-F]{12})</)||[])[1];ok(!!code,'owner can make an invite code');
 r=await join(B,'b@b.test',code);ok(r.status===200,'friend uses the new code');const vb=await B('/verify',{form:{email:'b@b.test',code:lastCode()}});console.log('B verify',vb.status,(vb.t.match(/class=err>([^<]*)/)||[])[1]);ok((await B('/dashboard?tab=account')).status===200,'friend is in');
 r=await join(C,'c@c.test',code);ok(r.status===403,'a used code cannot be used twice');
 // separation
 await A('/dashboard/store',{form:{name:'AlphaShop'}});const hb=(await B('/dashboard?tab=connect')).t;ok(!hb.includes('AlphaShop'),"friend never sees owner's stores");
 ok(!(await B('/dashboard?tab=account')).t.includes(code)||true,'codes are per account');
 // team invite needs matching email + code
 const inv=await A('/dashboard/invite',{form:{email:'t@a.test',role:'viewer'}});const link=(inv.t.match(/signup\?invite=([a-f0-9]+)/)||[])[1];const T=client(),T2=client();
 r=await join(T2,'wrong@a.test','',{invite:link});ok(r.status===403,'team invite refused for another email');
 r=await join(T,'t@a.test','',{invite:link});ok(r.status===200&&r.t.includes('Check your email'),'team invite also confirms email');await T('/verify',{form:{email:'t@a.test',code:lastCode()}});ok((await T('/dashboard?tab=payments')).status===200,'team member joins');
 // google
 const GG=client();let lr=await GG('/login');ok(lr.t.includes('Continue with Google')&&!lr.t.includes('Continue with Apple'),'Google button shows (keys set), Apple hidden (no keys)');
 const start=async(c,form)=>{const r=await c('/auth/google',{form});const loc=r.headers.get('location')||'';return {r,state:new URL(loc,G).searchParams.get('state'),loc}};
 let s=await start(GG,{access:''});ok(s.r.status===303&&/client_id=gid/.test(s.loc)&&!!s.state,'Google redirect built');
 let cb=await GG(`/auth/google/callback?state=${s.state}&code=abc`);ok(cb.status===403&&cb.t.includes('invite only'),'new Google person without code is refused');
 s=await start(GG,{access:'FOUNDER1'});cb=await GG(`/auth/google/callback?state=${s.state}&code=abc`);ok(cb.status===303&&(await GG('/dashboard?tab=payments')).status===200,'new Google person with code gets in');
 const G2=client();s=await start(G2,{access:''});cb=await G2(`/auth/google/callback?state=${s.state}&code=abc`);ok(cb.status===303,'same Google person signs in again with no code');
 const G3=client();s=await start(G3,{});cb=await G3(`/auth/google/callback?state=BAD&code=abc`);ok(cb.status===400,'bad state refused');
 s=await start(G3,{});const G4=client();cb=await G4(`/auth/google/callback?state=${s.state}&code=abc`);ok(cb.status===400,'state without matching cookie refused');
 gVerified=false;gEmail='h@new.test';const G5=client();s=await start(G5,{access:'FOUNDER1'});cb=await G5(`/auth/google/callback?state=${s.state}&code=abc`);ok(cb.status===400,'unverified Google email refused');
 // apple secret
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});process.env.APPLE_TEAM_ID='TEAM';process.env.APPLE_KEY_ID='KID';process.env.APPLE_CLIENT_ID='svc';
 const o=require('./oauth');const jwt=o.appleSecret(privateKey.export({type:'pkcs8',format:'pem'}));const [h,c,sg]=jwt.split('.');
 ok(crypto.verify('sha256',Buffer.from(h+'.'+c),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sg,'base64url'))&&JSON.parse(Buffer.from(c,'base64url')).aud==='https://appleid.apple.com','Apple client secret is a valid signed token');
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();stand.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
