// Own payment gateway starter. TEST MODE: no real card is ever charged or stored.
// Real money needs an acquirer adapter (see acquirer.js).
const http=require('http'),fs=require('fs'),crypto=require('crypto');
const PORT=process.env.PORT||3000, BASE=process.env.BASE_URL||`http://localhost:${PORT}`;
const ADMIN=process.env.ADMIN_KEY||'admin_'+crypto.randomBytes(6).toString('hex');
const DB='db.json'; const db=fs.existsSync(DB)?JSON.parse(fs.readFileSync(DB)):{merchants:{},payments:{}};
const save=()=>fs.writeFileSync(DB,JSON.stringify(db,null,2));
const acq=require('./acquirer'),ui=require('./ui'),stripe=require('./stripe');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const body=r=>new Promise(ok=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{ok(JSON.parse(d||'{}'))}catch{ok(Object.fromEntries(new URLSearchParams(d)))}})});
const money=(a,c)=>(a/100).toLocaleString('en-AU',{style:'currency',currency:c});
const sign=(secret,t)=>crypto.createHmac('sha256',secret).update(t).digest('hex');
const page=(t,b)=>`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>${t}</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f3ee;font-family:Georgia,serif;color:#2b2a28}
.c{background:#fff;width:min(420px,92vw);padding:40px;border-radius:20px;box-shadow:0 20px 60px #0001}
h1{font-weight:400;font-size:22px;margin:0 0 4px}.amt{font-size:38px;margin:12px 0 24px}
input{width:100%;box-sizing:border-box;padding:14px;margin:6px 0;border:1px solid #e3ded5;border-radius:10px;font-size:15px}
button{width:100%;padding:15px;margin-top:10px;border:0;border-radius:10px;background:#2b2a28;color:#fff;font-size:16px;cursor:pointer}
button.w{background:#fff;color:#2b2a28;border:1px solid #2b2a28}small{color:#8a857c;display:block;margin-top:16px;text-align:center}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:10px;border-bottom:1px solid #eee;text-align:left}</style><div class=c>${b}</div>`;

function hook(x,type,extra={}){ if(!x.webhook_url)return; const m=db.merchants[x.merchant];
 const t=JSON.stringify({type,id:x.id,order_id:x.order,status:x.status,amount:x.amount,...extra});
 const go=(n)=>fetch(x.webhook_url,{method:'POST',headers:{'content-type':'application/json','x-signature':sign(m.whsec,t)},body:t}).then(r=>{if(!r.ok)throw 0}).catch(()=>{if(n<3)setTimeout(()=>go(n+1),1000*4**n)});go(0);}
db.subs=db.subs||{};
const INTERVALS={day:864e5,week:6048e5,month:2592e6,year:31536e6};
const stepMs=sb=>sb.interval_ms||INTERVALS[sb.interval]||2592e6;
const RETRY_MS=+process.env.RETRY_MS||3*864e5, MAX_TRIES=3;
async function billDue(now=Date.now()){ let n=0;
 for(const sb of Object.values(db.subs)){ if(sb.status==='canceled'||sb.stripe||sb.next>now)continue;
  const r=await acq.charge(sb.token,sb.last4,sb.amount,true); sb.invoices=sb.invoices||[]; n++;
  if(r.ok){sb.invoices.push({at:now,amount:sb.amount,status:'paid',ref:r.ref});sb.tries=0;sb.status='active';sb.next=sb.next+stepMs(sb);
   hook(sb,'invoice.paid',{subscription:sb.id});}
  else{sb.tries=(sb.tries||0)+1;sb.invoices.push({at:now,amount:sb.amount,status:'failed'});
   if(sb.tries>=MAX_TRIES){sb.status='canceled';hook(sb,'subscription.canceled',{subscription:sb.id,reason:'payment_failed'});}
   else{sb.status='past_due';sb.next=now+RETRY_MS;hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries});}}
 } save(); return n;}
setInterval(()=>billDue().catch(console.error),+process.env.TICK_MS||60000);
http.createServer(async(q,s)=>{
 let mt;const u=new URL(q.url,BASE),p=u.pathname,send=(c,t,h='text/html')=>{s.writeHead(c,{'content-type':h});s.end(t)};
 const json=(c,o)=>send(c,JSON.stringify(o),'application/json');
 try{
 if(p==='/v1/merchants'&&q.method==='POST'){ if(u.searchParams.get('admin')!==ADMIN)return json(401,{error:'admin key'});
  const b=await body(q),id='m_'+crypto.randomBytes(4).toString('hex'),key='sk_test_'+crypto.randomBytes(16).toString('hex'),whsec='whsec_'+crypto.randomBytes(16).toString('hex');
  db.merchants[id]={id,name:b.name||'Store',key,whsec};save();return json(200,db.merchants[id]);}
 if(p==='/v1/sessions'&&q.method==='POST'){ const k=(q.headers.authorization||'').replace('Bearer ','');
  const m=Object.values(db.merchants).find(x=>x.key===k); if(!m)return json(401,{error:'bad api key'});
  const b=await body(q),id='pay_'+crypto.randomBytes(8).toString('hex');
  db.payments[id]={id,merchant:m.id,amount:+b.amount,currency:(b.currency||'AUD').toUpperCase(),order:b.order_id,return_url:b.return_url,webhook_url:b.webhook_url,status:'pending',created:Date.now(),mode:b.mode==='subscription'?'subscription':'payment',interval:b.interval,interval_ms:b.interval_ms?+b.interval_ms:undefined,email:b.email};save();
  if(stripe.on()){try{const c=await stripe.checkout(db.payments[id],m.name,BASE);Object.assign(db.payments[id],{stripe_session:c.id,stripe_url:c.url});save();}catch(e){delete db.payments[id];save();return json(502,{error:e.message});}}
  return json(200,{id,url:`${BASE}/pay/${id}`});}
 let m=p.match(/^\/pay\/(\w+)$/);
 if(m){const x=db.payments[m[1]];if(!x)return send(404,'Not found');
  if(q.method==='POST'){ const f=await body(q); const t=await acq.tokenize(f); let r={ok:false};
    if(t.ok)r=await acq.charge(t.token,t.last4,x.amount,false);
    x.status=r.ok?'paid':'failed';x.ref=r.ref;x.last4=t.last4;
    if(r.ok&&x.mode==='subscription'){const id='sub_'+crypto.randomBytes(8).toString('hex'),step=stepMs(x);
      db.subs[id]={id,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval,interval_ms:x.interval_ms,token:t.token,last4:t.last4,email:x.email,
       status:'active',next:Date.now()+step,tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid',ref:r.ref}],created:Date.now()};x.subscription=id;}
    save();hook(x,r.ok?'payment.paid':'payment.failed',{subscription:x.subscription});
    s.writeHead(303,{location:x.return_url?x.return_url+(x.return_url.includes('?')?'&':'?')+`pay_id=${x.id}&status=${x.status}`:`/pay/${x.id}`});return s.end();}
  if(x.stripe_url&&x.status==='pending'&&q.method==='GET'){s.writeHead(302,{location:x.stripe_url});return s.end();}
  if(x.status==='paid')return send(200,ui.done(x,db.merchants[x.merchant]));
  return send(200,ui.checkout(x,db.merchants[x.merchant]));}


 

 if((mt=p.match(/^\/v1\/payments\/(\w+)\/refund$/))&&q.method==='POST'){const k=(q.headers.authorization||'').replace('Bearer ','');const mm=Object.values(db.merchants).find(x=>x.key===k);if(!mm)return json(401,{error:'bad api key'});
  const x=db.payments[mt[1]];if(!x||x.merchant!==mm.id)return json(404,{error:'not found'});if(x.status!=='paid')return json(400,{error:'not refundable',status:x.status});
  await (x.pi?stripe.refund(x.pi):acq.refund(x));x.status='refunded';save();hook(x,'payment.refunded');return json(200,{id:x.id,status:x.status});}
 if(p.startsWith('/v1/subscriptions')){const k=(q.headers.authorization||'').replace('Bearer ','');const mm=Object.values(db.merchants).find(x=>x.key===k);if(!mm)return json(401,{error:'bad api key'});
  const strip=({token,...r})=>r; mt=p.match(/^\/v1\/subscriptions\/(\w+)(\/cancel)?$/);
  if(!mt)return json(200,Object.values(db.subs).filter(x=>x.merchant===mm.id).map(strip));
  const sb=db.subs[mt[1]];if(!sb||sb.merchant!==mm.id)return json(404,{error:'not found'});
  if(mt[2]&&q.method==='POST'){if(sb.stripe_sub)await stripe.cancelSub(sb.stripe_sub).catch(()=>{});sb.status='canceled';save();hook(sb,'subscription.canceled',{subscription:sb.id,reason:'merchant'});}
  return json(200,strip(sb));}
 if(p==='/v1/admin/bill'&&u.searchParams.get('admin')===ADMIN){const adv=+u.searchParams.get('advance_ms')||0;return json(200,{billed:await billDue(Date.now()+adv)});}


 if(p==='/stripe/webhook'&&q.method==='POST'){let raw='';for await(const c of q)raw+=c;
  if(!stripe.verify(raw,q.headers['stripe-signature'])){s.writeHead(400);return s.end('bad signature');}
  const ev=JSON.parse(raw),o=ev.data.object,seen=db.events=db.events||{};if(seen[ev.id]){s.writeHead(200);return s.end('dup');}seen[ev.id]=1;
  const byId=id=>db.payments[id],bySub=id=>Object.values(db.subs).find(z=>z.stripe_sub===id);
  if(ev.type==='checkout.session.completed'){const x=byId(o.client_reference_id||(o.metadata||{}).pay_id);
   if(x&&x.status!=='paid'&&(o.payment_status==='paid'||o.payment_status==='no_payment_required')){x.status='paid';x.ref=o.payment_intent||o.subscription;x.pi=o.payment_intent;
    if(o.mode==='subscription'){const id='sub_'+crypto.randomBytes(8).toString('hex');db.subs[id]={id,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval||'month',stripe:true,stripe_sub:o.subscription,last4:'card',email:x.email,status:'active',next:Date.now()+stepMs(x),tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid'}],created:Date.now()};x.subscription=id;}
    save();hook(x,'payment.paid',{subscription:x.subscription});}}
  else if(ev.type==='checkout.session.expired'||ev.type==='checkout.session.async_payment_failed'){const x=byId(o.client_reference_id);if(x&&x.status==='pending'){x.status='failed';save();hook(x,'payment.failed');}}
  else if(ev.type==='invoice.paid'&&o.billing_reason==='subscription_cycle'){const sb=bySub(o.subscription);if(sb){sb.status='active';sb.next=Date.now()+stepMs(sb);sb.invoices.push({at:Date.now(),amount:o.amount_paid,status:'paid'});save();hook(sb,'invoice.paid',{subscription:sb.id});}}
  else if(ev.type==='invoice.payment_failed'){const sb=bySub(o.subscription);if(sb){sb.status='past_due';sb.tries=(sb.tries||0)+1;sb.invoices.push({at:Date.now(),amount:o.amount_due,status:'failed'});save();hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries});}}
  else if(ev.type==='customer.subscription.deleted'){const sb=bySub(o.id);if(sb&&sb.status!=='canceled'){if(sb.stripe_sub)await stripe.cancelSub(sb.stripe_sub).catch(()=>{});sb.status='canceled';save();hook(sb,'subscription.canceled',{subscription:sb.id,reason:o.cancellation_details&&o.cancellation_details.reason||'stripe'});}}
  else if(ev.type==='charge.refunded'){const x=Object.values(db.payments).find(z=>z.pi&&z.pi===o.payment_intent);if(x&&x.status==='paid'){x.status='refunded';save();hook(x,'payment.refunded');}}
  s.writeHead(200);return s.end('ok');}
 const authed=()=>u.searchParams.get('key')===ADMIN||(q.headers.cookie||'').split(/;\s*/).includes('op='+sign(ADMIN,'session'));
 if(p==='/login'){ if(q.method==='POST'){const f=await body(q);if(f.key===ADMIN){s.writeHead(303,{location:'/dashboard','set-cookie':`op=${sign(ADMIN,'session')}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`});return s.end();}return send(401,ui.login(true));}
  return send(200,ui.login(false));}
 if(p==='/logout'){s.writeHead(303,{location:'/login','set-cookie':'op=; Max-Age=0; Path=/'});return s.end();}
 if(p.startsWith('/dashboard')){ if(!authed()){ if(u.searchParams.has('key')||q.method!=='GET'||true){s.writeHead(401,{'content-type':'text/html'});return s.end(ui.login(false));}}
  const back=(t,m)=>{s.writeHead(303,{location:`/dashboard?tab=${t}`});s.end()};
  if(p==='/dashboard/refund'&&q.method==='POST'){const f=await body(q),x=db.payments[f.id];if(x&&x.status==='paid'){await (x.pi?stripe.refund(x.pi):acq.refund(x));x.status='refunded';save();hook(x,'payment.refunded');}return back('payments');}
  if(p==='/dashboard/cancel'&&q.method==='POST'){const f=await body(q),sb=db.subs[f.id];if(sb&&sb.status!=='canceled'){if(sb.stripe_sub)await stripe.cancelSub(sb.stripe_sub).catch(()=>{});sb.status='canceled';save();hook(sb,'subscription.canceled',{subscription:sb.id,reason:'merchant'});}return back('subscriptions');}
  if(p==='/dashboard/store'&&q.method==='POST'){const f=await body(q),id='m_'+crypto.randomBytes(4).toString('hex');db.merchants[id]={id,name:String(f.name||'Store').slice(0,60),key:'sk_test_'+crypto.randomBytes(16).toString('hex'),whsec:'whsec_'+crypto.randomBytes(16).toString('hex')};save();return back('connect');}
  if(u.searchParams.get('refund')){const x=db.payments[u.searchParams.get('refund')];if(x&&x.status==='paid'){await (x.pi?stripe.refund(x.pi):acq.refund(x));x.status='refunded';save();}}
  const tab=u.searchParams.get('tab')||(u.searchParams.has('refund')?'payments':'overview');
  return send(200,ui.dash({tab,payments:Object.values(db.payments).sort((a,b)=>b.created-a.created),subs:Object.values(db.subs).sort((a,b)=>b.created-a.created),merchants:Object.values(db.merchants),base:BASE}));}
 send(200,ui.home());
 }catch(e){json(500,{error:e.message})}
}).listen(PORT,()=>console.log(`Gateway ${BASE}\nADMIN_KEY=${ADMIN}`));
