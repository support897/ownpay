// OwnPay: accounts, teams, stores, payments, subscriptions. One handler for local and Vercel.
const crypto=require('crypto'),store=require('./store'),acq=require('./acquirer'),ui=require('./ui');
const bank=require('./adapters').bank||{on:()=>false};
const E=process.env;
const rid=(p,n=8)=>p+crypto.randomBytes(n).toString('hex'),sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const sign=(k,t)=>crypto.createHmac('sha256',k).update(t).digest('hex');
const pwHash=pw=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+crypto.scryptSync(pw,s,32).toString('hex')};
const pwOk=(pw,h)=>{try{const[s,k]=h.split(':'),b=crypto.scryptSync(pw,Buffer.from(s,'hex'),32),a=Buffer.from(k,'hex');return a.length===b.length&&crypto.timingSafeEqual(a,b)}catch{return false}};
const INTERVALS={day:864e5,week:6048e5,month:2592e6,year:31536e6};
const stepMs=x=>x.interval_ms||INTERVALS[x.interval]||2592e6;
const RETRY_MS=+E.RETRY_MS||3*864e5,MAX_TRIES=3;
const WRITERS=['owner','admin'];
const readBody=async q=>{let d='';for await(const c of q){d+=c;if(d.length>2e5)break}return d};
const parse=raw=>{try{return JSON.parse(raw||'{}')}catch{return Object.fromEntries(new URLSearchParams(raw))}};
const cookie=(q,n)=>((q.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(n+'='))||'').slice(n.length+1);
const emailOk=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)&&e.length<200;
const join=(u,qs)=>u+(u.includes('?')?'&':'?')+qs;
const cleanUrl=u=>{try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x.toString():undefined}catch{return undefined}};

// ---- webhooks to stores: sent now, retried later if the store is down ----
async function deliver(d){try{const r=await fetch(d.url,{method:'POST',headers:{'content-type':'application/json','x-signature':d.sig},body:d.body,signal:AbortSignal.timeout(5000)});if(!r.ok)throw 0;await store.del('outbox',d.id);return true}
 catch{d.tries=(d.tries||0)+1;if(d.tries>=8){await store.del('outbox',d.id);return false}d.next=Date.now()+Math.min(4**d.tries*1000,216e5);await store.put('outbox',d);return false}}
async function hook(x,type,extra={}){if(!x.webhook_url)return;const m=await store.get('merchant',x.merchant);if(!m)return;
 const body=JSON.stringify({type,id:x.id,order_id:x.order,status:x.status,amount:x.amount,...extra});
 await deliver({id:rid('wh_'),acct:x.acct,created:Date.now(),url:x.webhook_url,body,sig:sign(m.whsec,body),tries:0,next:0})}
async function retryOutbox(now=Date.now()){let n=0;for(const d of await store.list('outbox',null,200)){if(d.next<=now){await deliver(d);n++}}return n}

// ---- subscriptions we run ourselves (test acquirer). A real bank adapter runs its own renewals. ----
async function billDue(now=Date.now()){let n=0;
 for(const sb of await store.list('sub',null,1000)){if(sb.status==='canceled'||sb.bank||sb.next>now)continue;
  const r=await acq.charge(sb.token,sb.last4,sb.amount,true);n++;
  if(r.ok){sb.invoices.push({at:now,amount:sb.amount,status:'paid',ref:r.ref});sb.tries=0;sb.status='active';sb.next=sb.next+stepMs(sb);await store.put('sub',sb);await hook(sb,'invoice.paid',{subscription:sb.id})}
  else{sb.tries=(sb.tries||0)+1;sb.invoices.push({at:now,amount:sb.amount,status:'failed'});
   if(sb.tries>=MAX_TRIES){sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason:'payment_failed'})}
   else{sb.status='past_due';sb.next=now+RETRY_MS;await store.put('sub',sb);await hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries})}}}
 return n}

// ---- auth ----
async function auth(q){const t=cookie(q,'op_s');if(!t)return null;const s=await store.get('session',sha(t));if(!s||s.exp<Date.now())return null;
 const user=await store.get('user',s.uid);if(!user)return null;
 const ms=await store.listIdx('member',user.id);if(!ms.length)return {user,none:true,session:s};
 const mem=ms.find(m=>m.acct===s.acct)||ms[0];const acct=await store.get('account',mem.acct);
 const accounts=[];for(const m of ms){const a=await store.get('account',m.acct);if(a)accounts.push({id:a.id,name:a.name,role:m.role})}
 return {user,acct,role:mem.role,accounts,session:s}}
async function startSession(user,acct){const tok=crypto.randomBytes(32).toString('hex');await store.put('session',{id:sha(tok),uid:user.id,acct,exp:Date.now()+2592e6,created:Date.now()});return tok}
const setCookie=(tok,secure)=>`op_s=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure?'; Secure':''}`;
async function limited(key){const r=await store.get('rl',key);return r&&r.n>=10&&r.until>Date.now()}
async function strike(key){const r=(await store.get('rl',key))||{id:key,n:0};if(r.until&&r.until<Date.now())r.n=0;r.n++;r.until=Date.now()+9e5;await store.put('rl',r)}
async function addMember(acctId,uid,role){await store.put('member',{id:acctId+':'+uid,acct:acctId,uid,role,_idx:uid,created:Date.now()})}
async function acceptInvite(token,user){const inv=await store.get('invite',token);if(!inv||inv.exp<Date.now()||inv.email!==user.email)return null;await addMember(inv.acct,user.id,inv.role);await store.del('invite',token);return inv.acct}

async function handler(q,s){
 const proto=(q.headers['x-forwarded-proto']||'http').split(',')[0],host=q.headers['x-forwarded-host']||q.headers.host,secure=proto==='https';
 const BASE=E.BASE_URL||`${proto}://${host}`,u=new URL(q.url,BASE),p=u.pathname.replace(/\/+$/,'')||'/',M=q.method;
 const H={'x-frame-options':'DENY','x-content-type-options':'nosniff','referrer-policy':'same-origin',...(secure?{'strict-transport-security':'max-age=31536000'}:{})};
 const send=(c,t,h={})=>{s.writeHead(c,{'content-type':'text/html; charset=utf-8',...H,...h});s.end(t)},json=(c,o)=>send(c,JSON.stringify(o),{'content-type':'application/json'});
 const go=(loc,h={})=>{s.writeHead(303,{location:loc,...H,...h});s.end()};
 try{
 if(M==='POST'&&q.headers.origin&&new URL(q.headers.origin).host!==host)return send(403,'Cross-site request blocked');
 const bearer=()=>(q.headers.authorization||'').replace('Bearer ','');
 const merchantByKey=async()=>{const k=bearer();return k?await store.byIdx('merchant',sha(k)):null};

 // ----- public: checkout page -----
 let m=p.match(/^\/pay\/(\w+)$/);
 if(m){const x=await store.get('payment',m[1]);if(!x)return send(404,'Not found');const mer=await store.get('merchant',x.merchant);
  if(M==='POST'){if(x.status!=='pending'&&x.status!=='failed')return go(`/pay/${x.id}`);
   const f=parse(await readBody(q)),t=await acq.tokenize(f);let r={ok:false};if(t.ok)r=await acq.charge(t.token,t.last4,x.amount,false);
   x.status=r.ok?'paid':'failed';x.ref=r.ref;x.last4=t.last4;
   if(r.ok&&x.mode==='subscription'){const id=rid('sub_');await store.put('sub',{id,acct:x.acct,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval,interval_ms:x.interval_ms,token:t.token,last4:t.last4,email:x.email,status:'active',next:Date.now()+stepMs(x),tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid',ref:r.ref}],created:Date.now()});x.subscription=id}
   await store.put('payment',x);await hook(x,r.ok?'payment.paid':'payment.failed',{subscription:x.subscription});
   return go(x.return_url?join(x.return_url,`pay_id=${x.id}&status=${x.status}`):`/pay/${x.id}`)}
  if(x.bank_url&&x.status==='pending'){s.writeHead(302,{location:x.bank_url,...H});return s.end()}
  if(x.status==='paid')return send(200,ui.done(x,mer));
  return send(200,ui.checkout(x,mer))}

 // ----- API for stores (Bearer key). Each key belongs to one store in one account. -----
 if(p==='/v1/sessions'&&M==='POST'){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const b=parse(await readBody(q)),amount=Math.round(+b.amount);if(!(amount>=50&&amount<=99999999))return json(400,{error:'amount must be in cents, 50 or more'});
  const cur=String(b.currency||'AUD').toUpperCase();if(!/^[A-Z]{3}$/.test(cur))return json(400,{error:'bad currency'});
  const id=rid('pay_'),x={id,acct:mer.acct,merchant:mer.id,amount,currency:cur,order:b.order_id==null?undefined:String(b.order_id).slice(0,100),return_url:cleanUrl(b.return_url),webhook_url:cleanUrl(b.webhook_url),status:'pending',created:Date.now(),mode:b.mode==='subscription'?'subscription':'payment',interval:INTERVALS[b.interval]?b.interval:undefined,interval_ms:b.interval_ms?+b.interval_ms:undefined,email:b.email};
  if(bank.on()){try{const c=await bank.checkout(x,mer.name,BASE);x.bank_session=c.id;x.bank_url=c.url}catch(e){return json(502,{error:e.message})}}
  await store.put('payment',x);return json(200,{id,url:`${BASE}/pay/${id}`})}
 if((m=p.match(/^\/v1\/payments\/(\w+)\/refund$/))&&M==='POST'){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const x=await store.get('payment',m[1]);if(!x||x.merchant!==mer.id)return json(404,{error:'not found'});if(x.status!=='paid')return json(400,{error:'not refundable',status:x.status});
  await doRefund(x);return json(200,{id:x.id,status:x.status})}
 if(p.startsWith('/v1/subscriptions')){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const strip=({token,acct,...r})=>r;const mt=p.match(/^\/v1\/subscriptions\/(\w+)(\/cancel)?$/);
  if(!mt)return json(200,(await store.list('sub',mer.acct)).filter(z=>z.merchant===mer.id).map(strip));
  const sb=await store.get('sub',mt[1]);if(!sb||sb.merchant!==mer.id)return json(404,{error:'not found'});
  if(mt[2]&&M==='POST')await doCancel(sb,'merchant');return json(200,strip(sb))}
 async function doRefund(x){await (x.pi&&bank.on()?bank.refund(x.pi):acq.refund(x));x.status='refunded';await store.put('payment',x);await hook(x,'payment.refunded')}
 async function doCancel(sb,reason){if(sb.status==='canceled')return;if(sb.bank_sub&&bank.on())await bank.cancelSub(sb.bank_sub).catch(()=>{});sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason})}

 // ----- bank webhook (any bank adapter) -----
 if(p==='/bank/webhook'&&M==='POST'){const raw=await readBody(q);const ev=bank.on()?bank.normalize(raw,q.headers):{bad:true};
  if(ev.bad)return send(400,'bad signature');if(ev.id&&!(await store.once('bankevent',ev.id)))return send(200,'dup');
  const bySub=id=>store.byIdx('sub',id);
  if(ev.type==='paid'){const x=await store.get('payment',ev.pay_id);if(x&&x.status!=='paid'){x.status='paid';x.ref=ev.ref;x.pi=ev.pi;x._idx=ev.pi||undefined;
    if(ev.sub){const id=rid('sub_');await store.put('sub',{id,acct:x.acct,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval||'month',bank:true,bank_sub:ev.sub,_idx:ev.sub,last4:'card',email:x.email,status:'active',next:Date.now()+stepMs(x),tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid'}],created:Date.now()});x.subscription=id}
    await store.put('payment',x);await hook(x,'payment.paid',{subscription:x.subscription})}}
  else if(ev.type==='failed'){const x=await store.get('payment',ev.pay_id);if(x&&x.status==='pending'){x.status='failed';await store.put('payment',x);await hook(x,'payment.failed')}}
  else if(ev.type==='renewed'){const sb=await bySub(ev.sub);if(sb){sb.status='active';sb.next=Date.now()+stepMs(sb);sb.invoices.push({at:Date.now(),amount:ev.amount,status:'paid'});await store.put('sub',sb);await hook(sb,'invoice.paid',{subscription:sb.id})}}
  else if(ev.type==='renewal_failed'){const sb=await bySub(ev.sub);if(sb){sb.status='past_due';sb.tries=(sb.tries||0)+1;sb.invoices.push({at:Date.now(),amount:ev.amount,status:'failed'});await store.put('sub',sb);await hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries})}}
  else if(ev.type==='canceled'){const sb=await bySub(ev.sub);if(sb&&sb.status!=='canceled'){sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason:ev.reason||'bank'})}}
  else if(ev.type==='refunded'){const x=await store.byIdx('payment',ev.pi);if(x&&x.status==='paid'){x.status='refunded';await store.put('payment',x);await hook(x,'payment.refunded')}}
  return send(200,'ok')}

 // ----- timers: Vercel Cron calls this daily; locally a timer does it -----
 if(p==='/api/cron'){if(!E.CRON_SECRET||bearer()!==E.CRON_SECRET)return send(401,'no');return json(200,{billed:await billDue(),retried:await retryOutbox()})}
 if(p==='/v1/admin/bill'&&E.ADMIN_KEY&&u.searchParams.get('admin')===E.ADMIN_KEY&&E.ALLOW_TIME_TRAVEL==='1'){return json(200,{billed:await billDue(Date.now()+(+u.searchParams.get('advance_ms')||0)),retried:await retryOutbox(Date.now()+1e9)})}
 if(p==='/health')return json(200,{ok:true,db:store.kind,bank:require('./adapters').name});

 // ----- sign up / sign in -----
 const me=await auth(q);
 if(p==='/signup'||p==='/login'){const isUp=p==='/signup',inv=u.searchParams.get('invite')||'';
  if(M==='GET'){let pre='';if(inv){const i=await store.get('invite',inv);if(i&&i.exp>Date.now())pre=i.email}
   return send(200,(isUp?ui.signup:ui.login)('',inv,pre))}
  const f=parse(await readBody(q)),email=String(f.email||'').trim().toLowerCase(),invite=f.invite||'';
  const fail=(code,msg)=>send(code,(isUp?ui.signup:ui.login)(msg,invite,email));
  if(await limited('ip:'+(q.headers['x-forwarded-for']||'').split(',')[0]+':'+email))return fail(429,'Too many tries. Wait 15 minutes.');
  if(!emailOk(email))return fail(400,'Enter a valid email address.');
  let user;
  if(isUp){const pw=String(f.password||'');if(pw.length<10)return fail(400,'Use a password with at least 10 characters.');
   if(!(await store.once('email',email)))return fail(400,'That email already has an account. Sign in instead.');
   user={id:rid('u_'),email,name:String(f.name||email.split('@')[0]).slice(0,60),pass:pwHash(pw),created:Date.now()};await store.put('user',{...user,_idx:email});
   if(invite){const a=await acceptInvite(invite,user);if(a){const t=await startSession(user,a);return go('/dashboard',{'set-cookie':setCookie(t,secure)})}}
   const acct={id:rid('a_'),name:String(f.workspace||user.name+"'s business").slice(0,60),owner:user.id,created:Date.now()};await store.put('account',acct);await addMember(acct.id,user.id,'owner');
   return go('/dashboard?tab=connect',{'set-cookie':setCookie(await startSession(user,acct.id),secure)})}
  user=await store.byIdx('user',email);const key='ip:'+(q.headers['x-forwarded-for']||'').split(',')[0]+':'+email;
  if(!user||!pwOk(String(f.password||''),user.pass)){await strike(key);return fail(401,'Email or password is not right.')}
  let acctId;if(invite)acctId=await acceptInvite(invite,user);
  return go('/dashboard',{'set-cookie':setCookie(await startSession(user,acctId),secure)})}
 if(p==='/logout'){const t=cookie(q,'op_s');if(t)await store.del('session',sha(t));return go('/login',{'set-cookie':'op_s=; Max-Age=0; Path=/'})}
 if(p==='/'){return me&&!me.none?go('/dashboard'):send(200,ui.home())}

 // ----- dashboard: everything below is limited to the signed-in person's current account -----
 if(p.startsWith('/dashboard')){
  if(!me)return send(401,ui.login('',''));
  if(me.none)return send(403,ui.login('You no longer have access to any workspace. Ask an owner for a new invite.',''));
  const{user,acct,role,accounts}=me,canW=WRITERS.includes(role),isOwner=role==='owner',wantJson=(q.headers.accept||'').includes('application/json');
  const back=t=>go(`/dashboard?tab=${t}`),deny=()=>send(403,'You do not have permission to do that.');
  const view=async(tab,extra={})=>{
   const [payments,subs,merchants,mem,invs]=await Promise.all([store.list('payment',acct.id),store.list('sub',acct.id),store.list('merchant',acct.id),store.list('member',acct.id),store.list('invite',acct.id)]);
   const members=[];for(const mm of mem){const uu=await store.get('user',mm.uid);if(uu)members.push({uid:uu.id,name:uu.name,email:uu.email,role:mm.role,me:uu.id===user.id})}
   return ui.dash({tab,user,acct,role,canW,isOwner,accounts,payments,subs:subs.map(({token,...r})=>r),merchants,members,invites:invs.filter(i=>i.exp>Date.now()),base:BASE,...extra})};
  if(p==='/dashboard/switch'){const a=u.searchParams.get('acct');if(accounts.some(x=>x.id===a)){await store.put('session',{...me.session,acct:a})}return back('overview')}
  if(M==='POST'){const f=parse(await readBody(q));
   if(p==='/dashboard/store'){if(!canW)return deny();if((await store.list('merchant',acct.id)).length>=20)return send(400,'Store limit reached');
    const key='sk_test_'+crypto.randomBytes(16).toString('hex'),mer={id:rid('m_',4),acct:acct.id,name:String(f.name||'Store').slice(0,60),prefix:key.slice(0,14),whsec:'whsec_'+crypto.randomBytes(16).toString('hex'),_idx:sha(key),created:Date.now()};await store.put('merchant',mer);
    if(wantJson)return json(200,{id:mer.id,name:mer.name,key,whsec:mer.whsec});return send(200,await view('connect',{reveal:{name:mer.name,key,whsec:mer.whsec}}))}
   if(p==='/dashboard/roll'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const key='sk_test_'+crypto.randomBytes(16).toString('hex');Object.assign(mer,{prefix:key.slice(0,14),whsec:'whsec_'+crypto.randomBytes(16).toString('hex'),_idx:sha(key)});await store.put('merchant',mer);
    return send(200,await view('connect',{reveal:{name:mer.name,key,whsec:mer.whsec,rolled:true}}))}
   if(p==='/dashboard/refund'){if(!canW)return deny();const x=await store.get('payment',f.id);if(!x||x.acct!==acct.id)return send(404,'Not found');if(x.status==='paid')await doRefund(x);return back('payments')}
   if(p==='/dashboard/cancel'){if(!canW)return deny();const sb=await store.get('sub',f.id);if(!sb||sb.acct!==acct.id)return send(404,'Not found');await doCancel(sb,'merchant');return back('subscriptions')}
   if(p==='/dashboard/invite'){if(!canW)return deny();const email=String(f.email||'').trim().toLowerCase();if(!emailOk(email))return send(400,await view('team',{flash:'Enter a valid email address.'}));
    const rl=['admin','viewer'].includes(f.role)?f.role:'viewer',tok=crypto.randomBytes(20).toString('hex');await store.put('invite',{id:tok,acct:acct.id,email,role:rl,exp:Date.now()+6048e5,created:Date.now()});
    return send(200,await view('team',{flash:`Invite ready for ${email}. Send them this link (valid 7 days): ${BASE}/signup?invite=${tok}`,inviteLink:`${BASE}/signup?invite=${tok}`}))}
   if(p==='/dashboard/invite/revoke'){if(!canW)return deny();const i=await store.get('invite',f.id);if(i&&i.acct===acct.id)await store.del('invite',i.id);return back('team')}
   if(p==='/dashboard/member/remove'){if(!isOwner)return deny();const mm=await store.get('member',acct.id+':'+f.uid);if(!mm||mm.role==='owner')return send(400,'Owners cannot be removed.');await store.del('member',mm.id);return back('team')}
   return send(404,'Not found')}
  const tab=['overview','payments','subscriptions','connect','team'].includes(u.searchParams.get('tab'))?u.searchParams.get('tab'):'overview';
  return send(200,await view(tab))}
 send(404,ui.home())
 }catch(e){console.error(e);if(!s.headersSent)s.writeHead(500,{'content-type':'application/json'});s.end(JSON.stringify({error:'Something went wrong'}))}
}
module.exports={handler,billDue,retryOutbox};
