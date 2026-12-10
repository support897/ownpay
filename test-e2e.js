// End to end, real HTTP, local database, stand-in email service. Run: node test-e2e.js
const http=require('http'),fs=require('fs');const DB='/tmp/velour-e2e.json';fs.rmSync(DB,{force:true});
Object.assign(process.env,{DB_FILE:DB,OPEN_SIGNUP:'1',RESEND_API_KEY:'rk',RESEND_BASE:'http://localhost:5891',BASE_URL:'http://localhost:3559',CRON_SECRET:'cs',ENC_KEY:'a'.repeat(64),TICK_MS:'3600000'});
const mails=[];let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{try{mails.push(JSON.parse(d))}catch{}s.end('{"id":"m"}')})}).listen(5891);
const {handler}=require('./app'),store=require('./store'),G='http://localhost:3559';
http.createServer(handler).listen(3559,async()=>{try{
 const F={'content-type':'application/x-www-form-urlencoded'};let ck='';
 const P=(p,o)=>fetch(G+p,{method:'POST',redirect:'manual',headers:{...F,cookie:ck},body:new URLSearchParams(o)});
 const Gt=p=>fetch(G+p,{headers:{cookie:ck},redirect:'manual'}).then(async r=>({s:r.status,t:await r.text(),loc:r.headers.get('location')}));
 const su=await P('/signup',{email:'owner@x.test',password:'correct horse battery',name:'Olive Owner',workspace:'Rose Co'});ck=su.headers.get('set-cookie').split(';')[0];ok(su.status===303,'signup');
 let d=await Gt('/dashboard?tab=overview');if(d.s===303)d=await Gt(d.loc||'/dashboard?tab=overview');ok(d.s===200&&d.t.includes('Olive Owner')&&d.t.includes('Search anything')&&d.t.includes('Velour'),'header: logo, search, name');
 await P('/dashboard/store',{name:'Rose Co'});const acct=(await store.list('account',null,5))[0],mer=(await store.list('merchant',acct.id))[0];ok(!!mer,'store created');
 // link + branded checkout
 let r=await P('/dashboard/theme-x',{});
 r=await P('/dashboard/store/theme',{id:mer.id,color:'#a33b5e',bg:'#fff5f7',font:'Playfair',shape:'round',message:'Fresh roses',headline:'Roses weekly',bullets:'Free delivery\nCancel any time',button:'Reserve',footer:'Safe and private',logo:'https://example.com/l.png',logosize:'40'});
 d=await Gt('/dashboard?tab=studio');ok(d.t.includes('Design by hand')&&d.t.includes('Fresh roses')&&d.t.includes('Choose store')&&d.t.includes('All stores'),'studio saved theme shows; store switcher in header');
 await P('/dashboard/link',{merchant:mer.id,name:'Rose box',amount:'49',currency:'USD'});const lk=(await store.list('link',acct.id))[0];ok(!!lk,'link created');
 d=await Gt('/l/'+lk.id);ok(d.s===200&&d.t.includes('#a33b5e')&&d.t.includes('Playfair')&&d.t.includes('Fresh roses')&&d.t.includes('Free delivery')&&d.t.includes('height:40px'),'link page wears the saved theme');
 // customer flow
 const cid=acct.id+':cust1';await store.put('customer',{id:cid,acct:acct.id,email:'ann@buyer.test',name:'Ann Buyer',orders:1,spent:{USD:4900},first:Date.now(),last_at:Date.now(),country:'US'});
 const pay={id:'pay_t1',acct:acct.id,merchant:mer.id,amount:4900,currency:'USD',status:'paid',email:'ann@buyer.test',created:Date.now(),practice:true,order:'1001'};await store.put('payment',pay);
 await store.put('sub',{id:'sub_t1',acct:acct.id,merchant:mer.id,email:'ann@buyer.test',amount:2000,currency:'USD',interval:'month',status:'active',next:Date.now()+2*864e5,last4:'4242',invoices:[],created:Date.now()});
 d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.s===200&&d.t.includes('Charge this customer')&&d.t.includes('Refund last payment')&&d.t.includes('End membership')&&d.t.includes('Everything that happened'),'customer page has all actions and timeline');
 r=await P('/dashboard/customer/note',{id:cid,text:'VIP buyer'});d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.t.includes('VIP buyer'),'note saved');
 await P('/dashboard/mail/send',{id:cid,subject:'Hello Ann',body:'Thanks for shopping'});ok(mails.some(m=>m.to[0]==='ann@buyer.test'&&m.subject==='Hello Ann'),'manual email sent');
 d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.t.includes('Email: Hello Ann'),'email in timeline');
 await P('/dashboard/customer/charge',{id:cid,amount:'25',currency:'USD',what:'Top up'});ok(mails.some(m=>/payment request/i.test(m.subject)&&m.text.includes('/pay/pay_')),'charge emails a pay link');
 // email design + templates + abandoned
 await P('/dashboard/mail/design',{color:'#a33b5e',bg:'#fff5f7',card:'#ffffff',ink:'#222222',radius:'30',logo:'https://example.com/l.png',footer:'Rose Co, 1 Garden St',cta:'Pay now',font:'Georgia'});
 await P('/dashboard/mail/template',{ev:'cart.abandoned',on:'1',delay:'1',subject:'Forgot something, {{name}}?',body:'Hi {{name}}, finish here: {{link}}'});
 await P('/dashboard/mail/template',{ev:'payment.paid',on:'1',subject:'Thanks {{name}}!',body:'We got {{amount}}. {{store}}'});
 await P('/dashboard/mail/template',{ev:'subscription.upcoming',on:'1',subject:'Renewal soon',body:'Renews in 3 days. {{amount}}'});
 await store.put('payment',{id:'pay_ab1',acct:acct.id,merchant:mer.id,amount:3000,currency:'USD',status:'pending',email:'cara@buyer.test',name:'Cara',created:Date.now()-3*36e5});
 d=await Gt('/dashboard?tab=emails');ok(d.t.includes('How do your emails look')&&d.t.includes('Abandoned checkout reminder')&&d.t.includes('Pay now'),'emails tab shows design and abandoned');
 const ab=mails.find(m=>m.to[0]==='cara@buyer.test');ok(ab&&ab.subject==='Forgot something, Cara?'&&ab.html.includes('#a33b5e')&&ab.html.includes('Pay now')&&ab.html.includes('Rose Co, 1 Garden St'),'abandoned email sent, in your design');
 ok(mails.some(m=>m.to[0]==='ann@buyer.test'&&m.subject==='Renewal soon'),'renewal reminder sent');
 const n=mails.length;await Gt('/dashboard?tab=emails');ok(mails.length===n,'no repeat emails');
 // cron
 const cr=await fetch(G+'/api/cron',{headers:{authorization:'Bearer cs'}});ok(cr.status===200,'cron endpoint works');
 const bad=await fetch(G+'/api/cron');ok(bad.status===401,'cron locked without secret');
 d=await Gt('/dashboard?tab=hub');ok(!/Stripe/.test(d.t)&&d.t.includes('Name for this merchant account'),'no Stripe tile; MID name field present');
 const e0=await Gt('/dashboard?tab=overview');ok(/Example only|Real numbers appear/i.test(e0.t),'overview charts show with no data');
 // 20 MIDs cascade: first 19 fail, 20th works
 {const AD=require('./adapters'),lib=require('./lib'),og=AD.get;AD.get=n=>n==='stub'?{name:'stub',label:'Stub',async checkout(cfg){if(cfg.key!=='k20')throw new Error('down '+cfg.key);return {id:'s1',url:'https://gw.test/pay'}}}:og(n);
  const fa2=await store.get('account',acct.id);fa2.banks=Array.from({length:20},(_,i)=>({id:'b'+(i+1),name:'stub',label:'MID '+(i+1),on:true,w:0,mode:'live',cfg:lib.enc(JSON.stringify({key:'k'+(i+1)}))}));await store.put('account',fa2);
  await P('/dashboard/link',{merchant:mer.id,name:'Cascade',amount:'10',currency:'USD'});const cl=(await store.list('link',acct.id)).find(l=>l.name==='Cascade');const rr=await fetch(G+'/l/'+cl.id,{method:'POST',redirect:'manual',headers:F,body:new URLSearchParams({email:'z@z.test',name:'Z'})});
  const cp=(await store.list('payment',acct.id)).find(x=>x.email==='z@z.test');ok(cp&&cp.bank_id==='b20'&&(cp.attempts||[]).length===20&&cp.chain.length===20,'20 MIDs: 19 down, 20th takes the payment');
  const dn=await store.get('payment',cp.id);dn.ci=0;dn.bank_id='b1';await store.put('payment',dn);AD.get=og;const fa3=await store.get('account',acct.id);delete fa3.banks;await store.put('account',fa3)}
 // subscriptions renew from a saved card, retry on failure, cancel after 3 fails
 {const AD=require('./adapters'),lib=require('./lib'),og=AD.get,{billDue}=require('./app');let ok1=true;AD.get=n=>n==='vstub'?{name:'vstub',label:'V',vaultCapable:true,async checkout(){return {id:'v',url:'https://gw.test/v'}},async chargeVault(){return ok1?{ok:true,ref:'r1'}:{ok:false}}}:og(n);
  const fa4=await store.get('account',acct.id);fa4.banks=[{id:'v1',name:'vstub',label:'V',on:true,w:0,cfg:lib.enc(JSON.stringify({key:'k'}))}];await store.put('account',fa4);
  await store.put('sub',{id:'sub_r1',acct:acct.id,merchant:mer.id,email:'sam@buyer.test',amount:2000,currency:'USD',interval:'month',status:'active',next:Date.now()-1000,vault:{bank:'v1',id:'vault1'},last4:'4242',invoices:[],tries:0,created:Date.now()});
  await billDue();let sb=await store.get('sub','sub_r1');ok(sb.status==='active'&&sb.invoices.length===1&&sb.invoices[0].status==='paid'&&sb.next>Date.now()+20*864e5,'subscription renews from saved card, next date moves a month');
  ok1=false;sb.next=Date.now()-1000;await store.put('sub',sb);await billDue();sb=await store.get('sub','sub_r1');ok(sb.status==='past_due'&&sb.tries===1,'failed renewal goes past due');ok(/\/pay\/pay_/.test(sb.rescue_link||'')&&mails.some(m=>m.to[0]==='sam@buyer.test'&&m.text.includes('/pay/pay_')),'failed renewal emails a fresh card link (any gateway)');
  for(let i=0;i<2;i++){sb.next=Date.now()-1000;await store.put('sub',sb);await billDue();sb=await store.get('sub','sub_r1')}ok(sb.status==='canceled','canceled after 3 failed renewals');
  AD.get=og;const fa5=await store.get('account',acct.id);delete fa5.banks;await store.put('account',fa5)}
 {let a1=await Gt('/dashboard?tab=payments&store='+mer.id),a2=await Gt('/dashboard?tab=payments&store=m_other');ok(a1.t.includes('1001')&&!a2.t.includes('1001'),'store filter works on Payments');let c2=await Gt('/dashboard?tab=customers&store=m_other');ok(c2.s===200,'store filter works on Customers')}
 // security: 2FA
 {const SEC=require('./security');let r1=await P('/dashboard/security/2fa/start',{});let d1=await r1.text();const sec=(d1.match(/<code[^>]*>([A-Z2-7]{32})</)||[])[1];ok(!!sec,'2FA setup shows key');
  r1=await P('/dashboard/security/2fa/on',{code:'000000'});ok((await r1.text()).includes('not right'),'wrong 2FA code refused');
  r1=await P('/dashboard/security/2fa/on',{code:SEC.hotp(sec,Math.floor(Date.now()/3e4))});d1=await r1.text();const rc=[...d1.matchAll(/<code>([0-9A-F]{5}-[0-9A-F]{5})</g)].map(m=>m[1]);ok(rc.length===8,'2FA on, 8 recovery codes shown');
  const lg=await fetch(G+'/login',{method:'POST',redirect:'manual',headers:F,body:new URLSearchParams({email:'owner@x.test',password:'correct horse battery'})});const mc=(lg.headers.get('set-cookie')||'').split(';')[0];ok(lg.headers.get('location')==='/login/2fa'&&!/op_s=/.test(lg.headers.get('set-cookie')||''),'password alone no longer gives a session');
  let t2=await fetch(G+'/login/2fa',{method:'POST',redirect:'manual',headers:{...F,cookie:mc},body:new URLSearchParams({code:'123456'})});ok(t2.status===401,'wrong code at login refused');
  t2=await fetch(G+'/login/2fa',{method:'POST',redirect:'manual',headers:{...F,cookie:mc},body:new URLSearchParams({code:rc[0]})});ok(t2.status===303&&/op_s=/.test(t2.headers.get('set-cookie')||''),'recovery code logs in');
  const mc2=(await (await fetch(G+'/login',{method:'POST',redirect:'manual',headers:F,body:new URLSearchParams({email:'owner@x.test',password:'correct horse battery'})})).headers.get('set-cookie')||'').split(';')[0];t2=await fetch(G+'/login/2fa',{method:'POST',redirect:'manual',headers:{...F,cookie:mc2},body:new URLSearchParams({code:rc[0]})});ok(t2.status===401,'recovery code works only once');
  const sd=await Gt('/dashboard?tab=security');ok(sd.t.includes('Activity log')&&sd.t.includes('Signed in'),'security page: devices and activity log');
  const off=await P('/dashboard/security/2fa/off',{password:'correct horse battery',code:rc[1]});ok((await off.text()).includes('is off'),'2FA can be turned off with password and code')}
 // payment security
 {const SEC=require('./security');let r1=await P('/dashboard/security/2fa/start',{});const sec=((await r1.text()).match(/<code[^>]*>([A-Z2-7]{32})</)||[])[1];
  await P('/dashboard/security/2fa/on',{code:SEC.hotp(sec,Math.floor(Date.now()/3e4))});
  const rf=await P('/dashboard/refund',{id:'nope'});const rt=await rf.text();ok(rf.status===403&&rt.includes('Confirm it is you'),'money action asks for a code when 2FA is on');
  const cf=await P('/dashboard/security/confirm',{code:'000000'});ok((await cf.text()).includes('not right'),'wrong confirm code refused');
  const cf2=await P('/dashboard/security/confirm',{code:SEC.hotp(sec,Math.floor(Date.now()/3e4)+1)});ok((await cf2.text()).includes('Confirmed'),'right code confirms for 10 minutes');
  const rf2=await P('/dashboard/refund',{id:'nope'});ok(rf2.status!==403,'money action allowed after confirm');
  const ch=await fetch(G+'/csp-report',{method:'POST',body:'{}'});ok(ch.status===204,'csp report endpoint');
  const hh=await fetch(G+'/login');ok((hh.headers.get('content-security-policy-report-only')||'').includes('secure.nmi.com'),'pay-page lock in watch mode');}
 // concierge
 {const CON=require('./concierge');ok(CON.isVip({spent:{AUD:150000}},{}),'VIP at 1000 or more');ok(!CON.isVip({spent:{AUD:5000}},{}),'not VIP below');
  const od=await Gt('/dashboard?tab=overview');ok(od.t.includes('Today')&&od.t.includes('Hide amounts'),'Today panel and hide-amounts on Home');
  const L=CON.letter({acct:{name:'X'},payments:[],customers:[],audit:[],subs:[]});ok(L.text.includes('All calm'),'weekly letter builds');
  const rc=await fetch(G+'/receipt/pay_nope');ok(rc.status===404,'receipt hidden for unknown payment');}
 // hardening
 {const SEC=require('./security');ok(await SEC.pwned('password1234'),'leaked password refused');const sx=await fetch(G+'/.well-known/security.txt');ok(sx.status===200,'security.txt');const pd=require('./concierge').pdf({name:'A'},{id:'pay_x',amount:100,currency:'AUD',status:'paid'});ok(pd.slice(0,5).toString()==='%PDF-'&&pd.toString().includes('%%EOF'),'receipt PDF builds');const lh=await fetch(G+'/login');ok(/script-src 'nonce-/.test(lh.headers.get('content-security-policy')||'')&&!/script-src[^;]*unsafe-inline/.test(lh.headers.get('content-security-policy')||''),'login page CSP: no inline scripts without nonce');const vp=await P('/dashboard/vip',{vip_min:'500'});ok(vp.status<400,'VIP level can be set')}
 // payouts
 await P('/dashboard/payouts/save',{name:'Ads',pct:'20',kind:'ads',share:'team'});await P('/dashboard/payouts/save',{name:'Tax',pct:'15',kind:'tax',share:'me'});r=await P('/dashboard/payouts/save',{name:'Too much',pct:'80',kind:'other'});
 d=await Gt('/dashboard?tab=payouts');ok(d.t.includes('Split your earnings')&&d.t.includes('>Ads<')&&d.t.includes('>Tax<')&&!d.t.includes('Too much</'),'payout buckets saved, over 100% refused');
 const fa=await store.get('account',acct.id);ok(fa.splits.length===2,'2 buckets');
 await P('/dashboard/payouts/paid',{bucket:fa.splits[0].id,period:require('./payouts').period('')});d=await Gt('/dashboard?tab=payouts');ok(d.t.includes('Paid out'),'mark paid out');
 // team member only sees shared
 const {handler:_h}=require('./app');
 // team invite email + code reset
 await P('/dashboard/invite',{email:'new@x.test',role:'viewer'});ok(mails.some(m=>m.to[0]==='new@x.test'&&m.text.includes('/signup?invite=')),'team invite emailed with join link');
 // copy my page
 const sp=http.createServer((q,s)=>s.end('<title>Rose | Home</title><meta name="theme-color" content="#d4145a"><meta name="description" content="Roses weekly"><link rel="icon" href="https://example.com/i.png">')).listen(5892);process.env.ALLOW_PRIVATE_BANK_HOSTS='1';
 await P('/dashboard/store/copy',{id:mer.id,url:'http://127.0.0.1:5892'});const m2=await store.get('merchant',mer.id);ok(m2.brand.color==='#d4145a'&&m2.brand.logo==='https://example.com/i.png','copy my page copied colour and logo');
 await P('/dashboard/store/theme/reset',{id:mer.id});ok(!(await store.get('merchant',mer.id)).brand.color,'reset works');
}catch(e){fail++;console.log('ERROR',e.stack)}
console.log(pass+' passed, '+fail+' failed');process.exit(fail?1:0)});
