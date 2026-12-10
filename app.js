// OwnPay: accounts, teams, stores, payments, subscriptions. One handler for local and Vercel.
const crypto=require('crypto'),store=require('./store'),acq=require('./acquirer'),ui=require('./ui'),ui2=require('./ui2'),mail=require('./mail'),emailer=require('./emailer'),SEC=require('./security'),CON=require('./concierge'),brand=require('./brand');
const escrow=require('./escrow'),hosts=require('./hosts'),oauth=require('./oauth'),ai=require('./ai'),shopify=require('./shopify'),adapters=require('./adapters'),lib=require('./lib');
// Each account saves its own bank keys (encrypted). This finds the right bank for an account, or null.
const banksOf=a=>a.banks||(a.bank?[{id:'main',...a.bank,on:true}]:[]);
const bankFor=async(acctId,bankId)=>{const a=await store.get('account',acctId);if(!a)return null;const L=banksOf(a),b=bankId?L.find(z=>z.id===bankId):L.find(z=>z.on!==false);if(!b)return null;const ad=adapters.get(b.name);if(!ad)return null;return {ad,cfg:JSON.parse(lib.dec(b.cfg)),mode:b.mode,acct:a,id:b.id}};
// which gateways a payment tries, in order: the first matching order-value rule, otherwise the owner's priority list
const routeChain=(a,amount,cur)=>{const ids=banksOf(a).filter(b=>b.on!==false).map(b=>b.id),mj=lib.fromMinor(amount,cur);
 for(const r of a.routing||[]){if((r.cur==='ANY'||r.cur===cur)&&mj>=r.from&&(!r.to||mj<r.to)){const c=(r.chain||[]).filter(i=>ids.includes(i));if(c.length)return [...c,...ids.filter(i=>!c.includes(i))]}}
 const L=banksOf(a).filter(b=>b.on!==false&&b.w>0),tot=L.reduce((t,b)=>t+b.w,0);if(tot>0){let r=crypto.randomInt(tot),pick=L[0];for(const b of L){if(r<b.w){pick=b;break}r-=b.w}return [pick.id,...ids.filter(i=>i!==pick.id)]}return ids};
const rcfg=(r,c)=>{r=r||{};return {...r,max_amount:r.max_amount?lib.toMinor(r.max_amount,c):0,review_over:r.review_over?lib.toMinor(r.review_over,c):0}};
const clientIp=q=>String(q.headers['x-forwarded-for']||q.socket&&q.socket.remoteAddress||'').split(',')[0].trim();
const E=process.env;
const rid=(p,n=8)=>p+crypto.randomBytes(n).toString('hex'),sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const sign=(k,t)=>crypto.createHmac('sha256',k).update(t).digest('hex');
const pwHash=pw=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+crypto.scryptSync(pw,s,32).toString('hex')};
const pwOk=(pw,h)=>{try{const[s,k]=h.split(':'),b=crypto.scryptSync(pw,Buffer.from(s,'hex'),32),a=Buffer.from(k,'hex');return a.length===b.length&&crypto.timingSafeEqual(a,b)}catch{return false}};
const INTERVALS={day:864e5,week:6048e5,month:2592e6,year:31536e6};
const stepMs=x=>x.interval_ms||INTERVALS[x.interval]||2592e6;
const RETRY_MS=+E.RETRY_MS||3*864e5,MAX_TRIES=3;
const WRITERS=['owner','admin'],RL=require('./roles');
const readBody=async q=>{let d='';for await(const c of q){d+=c;if(d.length>2e5)break}return d};
const parse=raw=>{try{return JSON.parse(raw||'{}')}catch{return Object.fromEntries(new URLSearchParams(raw))}};
const cookie=(q,n)=>((q.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(n+'='))||'').slice(n.length+1);
const emailOk=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)&&e.length<200;
const TAGADA_JS=require('fs').readFileSync(require('path').join(__dirname,'tagada-bundle.js'));
const join=(u,qs)=>u+(u.includes('?')?'&':'?')+qs;
const cleanUrl=u=>{try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x.toString():undefined}catch{return undefined}};

// ---- webhooks to stores: sent now, retried later if the store is down ----
async function deliver(d){if(d.kind==='shopify'){try{await shopifyMark(await store.get('payment',d.pay));await store.del('outbox',d.id);return true}catch{d.tries=(d.tries||0)+1;if(d.tries>=12){await store.del('outbox',d.id);return false}d.next=Date.now()+Math.min(4**d.tries*1000,216e5);await store.put('outbox',d);return false}}
 try{if(!(await require('./adapters/custom').hostOkDns(d.url))){await store.del('outbox',d.id);return false}const r=await fetch(d.url,{redirect:'manual',method:'POST',headers:{'content-type':'application/json','x-signature':d.sig,...(d.sig2?{'x-timestamp':String(d.ts),'x-signature-v2':d.sig2}:{})},body:d.body,signal:AbortSignal.timeout(5000)});if(!r.ok)throw 0;await store.del('outbox',d.id);return true}
 catch{d.tries=(d.tries||0)+1;if(d.tries>=8){await store.del('outbox',d.id);return false}d.next=Date.now()+Math.min(4**d.tries*1000,216e5);await store.put('outbox',d);return false}}
// Shopify login for one store. Stores that gave Velour a Client ID + secret get a fresh token on their own every day.
async function shopCfg(mer){const sc=JSON.parse(lib.dec(mer.shopify.cfg));
 if(sc.cid&&sc.csec&&(!sc.token||!(sc.exp>Date.now()+36e5))){const t=await shopify.clientToken(mer.shopify.shop,sc.cid,sc.csec);sc.token=t.token;sc.exp=t.exp;mer.shopify.cfg=lib.enc(JSON.stringify(sc));await store.put('merchant',mer)}
if(sc.refresh&&!(sc.exp>Date.now()+3e5)){const k=mer.id;if(!shopCfg.busy)shopCfg.busy={};const run=shopCfg.busy[k]||(shopCfg.busy[k]=(async()=>{try{const f=await store.get('merchant',mer.id),c0=JSON.parse(lib.dec(f.shopify.cfg));if(c0.exp>Date.now()+3e5)return c0;const t=await shopify.refresh(f.shopify.shop,c0.refresh,E.SHOPIFY_CLIENT_ID,E.SHOPIFY_CLIENT_SECRET),c1={...c0,...t};f.shopify.cfg=lib.enc(JSON.stringify(c1));await store.put('merchant',f);return c1}finally{delete shopCfg.busy[k]}})());Object.assign(sc,await run)}
 return {shop:mer.shopify.shop,...sc,secret:sc.secret||sc.csec||E.SHOPIFY_CLIENT_SECRET}}
async function shopifyMark(x){if(!x||!x.shopify||x.shopify.marked)return;const m=await store.get('merchant',x.merchant);if(!m||!m.shopify)throw new Error('not connected');
 const c=await shopCfg(m);await shopify.markPaid(c,x.shopify.gid);x.shopify.marked=Date.now();await store.put('payment',x)}
let TS=0;
async function alertOwners(acctId,subject,text){try{for(const m of await store.list('member',null,500))if(m.acct===acctId&&m.role==='owner'){const u=await store.get('user',m.uid);if(u)mail.send({to:u.email,subject:'Velour alert: '+subject,text:text+'\n\nTime: '+new Date().toISOString()+'\nIf this was not you, change your password and turn on two-step login.'}).catch(()=>{})}}catch{}}
async function hook(x,type,extra={}){
 if(type==='payment.paid'&&!x.practice&&x.amount>=((x.risk_review_over)||50000))alertOwners(x.acct,'large payment',`A payment of ${(x.amount/100).toFixed(2)} ${x.currency} was paid (${x.id}).`);
 if((type==='payment.paid'||type==='payment.failed')&&!x.practice&&x.email){try{const c=await store.get('customer',x.acct+':'+sha(x.email).slice(0,16)),ac=await store.get('account',x.acct);if(CON.isVip(c,ac))alertOwners(x.acct,'VIP '+(type==='payment.paid'?'paid':'payment failed'),`VIP client ${c.name||c.email} (${x.email}): ${(x.amount/100).toFixed(2)} ${x.currency}. Open: https://velour.money/dashboard/customer?id=${encodeURIComponent(c.id)}`)}catch{}}
 if(type==='payment.refunded')alertOwners(x.acct,'refund',`Payment ${x.id} (${(x.amount/100).toFixed(2)} ${x.currency}) was refunded.`);
 await Promise.race([emailer.onEvent(store,x,type,E.BASE_URL||'https://velour.money',(ac,em)=>ac+':'+sha(em).slice(0,16)),new Promise(r=>setTimeout(r,8000))]);
 if(type==='payment.paid'&&x.shopify&&!x.practice){try{await shopifyMark(x)}catch{await store.put('outbox',{id:rid('wh_'),kind:'shopify',pay:x.id,acct:x.acct,created:Date.now(),tries:0,next:Date.now()+(+E.SHOPIFY_RETRY_MS||6e4)})}}
 if(!x.webhook_url)return;const m=await store.get('merchant',x.merchant);if(!m)return;
 const body=JSON.stringify({type,id:x.id,order_id:x.order,status:x.status,amount:x.amount,...extra});
 await deliver({id:rid('wh_'),acct:x.acct,created:Date.now(),url:x.webhook_url,body,sig:sign(m.whsec,body),ts:(TS=Date.now()),sig2:sign(m.whsec,TS+'.'+body),tries:0,next:0})}
async function retryOutbox(now=Date.now()){let n=0;for(const d of await store.list('outbox',null,200)){if(d.next<=now){await deliver(d);n++}}return n}

// ---- subscriptions we run ourselves (test acquirer). A real bank adapter runs its own renewals. ----
async function vaultCharge(sb){try{const bk=await bankFor(sb.acct,sb.vault.bank);if(!bk||!bk.ad.chargeVault)return {ok:false};const c=await bk.ad.chargeVault(bk.cfg,sb.vault.id,sb.amount,sb.currency,sb.id+'_'+sb.invoices.length,sb.vault);return {ok:!!c.ok,ref:c.ref}}catch{return {ok:false}}}
const etok=id=>sha('escrow:'+(E.ENC_KEY||'dev')+id).slice(0,24),tokOk=(id,t)=>{const a=Buffer.from(etok(id)),b=Buffer.from(String(t));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
let RESCUE=null;
async function billDue(now=Date.now()){let n=0;
 for(const px of await store.list('payment',null,2000)){if(!px.escrow)continue;let ch=escrow.sync(px,now);if(escrow.due(px,now)){escrow.release(px,'auto',now);ch=true;n++}if(ch)await store.put('payment',px)}
 for(const sb of await store.list('sub',null,1000)){if(sb.status==='canceled'||sb.bank||sb.next>now)continue;if(!(await store.once('billclaim',sb.id+':'+sb.next+':'+(sb.tries||0))))continue;
  const r=sb.vault?await vaultCharge(sb):await acq.charge(sb.token,sb.last4,sb.amount,true);n++;
  if(r.ok){sb.invoices.push({at:now,amount:sb.amount,status:'paid',ref:r.ref});sb.tries=0;sb.status='active';sb.next=sb.next+stepMs(sb);await store.put('sub',sb);await hook(sb,'invoice.paid',{subscription:sb.id})}
  else{sb.tries=(sb.tries||0)+1;sb.invoices.push({at:now,amount:sb.amount,status:'failed'});
   if(sb.tries>=MAX_TRIES){sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason:'payment_failed'})}
   else{sb.status='past_due';sb.next=now+RETRY_MS;try{if(RESCUE)sb.rescue_link=await RESCUE(sb)}catch{}await store.put('sub',sb);await hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries})}}}
 return n}

// ---- auth ----
async function auth(q){const t=cookie(q,'op_s');if(!t)return null;const s=await store.get('session',sha(t));if(!s||s.exp<Date.now())return null;
 const user=await store.get('user',s.uid);if(!user)return null;if(user.pwv&&s.created<user.pwv)return null;
 const ms=await store.listIdx('member',user.id);if(!ms.length)return {user,none:true,session:s};
 const mem=ms.find(m=>m.acct===s.acct)||ms[0];const acct=await store.get('account',mem.acct);
 const accounts=[];for(const m of ms){const a=await store.get('account',m.acct);if(a)accounts.push({id:a.id,name:a.name,role:m.role})}
 return {user,acct,role:mem.role,accounts,session:s}}
const mfaAudit=async(user,what,ip)=>{for(const m of await store.list('member',null,500))if(m.uid===user.id)await SEC.log(store,m.acct,user.email,what,ip)};
async function finishLogin(user,acctId,meta){const tok=await startSession(user,acctId,meta);const h=SEC.sha(meta.ip||'').slice(0,12);
 if(!(user.ips||[]).includes(h)){const first=!(user.ips||[]).length;user.ips=[...(user.ips||[]),h].slice(-20);await store.put('user',user);if(!first)mail.send({to:user.email,subject:'New sign-in to Velour',text:'Someone signed in to your Velour account from a new place.\n\nDevice: '+(meta.ua||'unknown')+'\nTime: '+new Date().toISOString()+'\n\nIf this was you, ignore this. If not, change your password now and turn on two-step login.'}).catch(()=>{})}
 await mfaAudit(user,'Signed in',meta.ip);return tok}
async function startSession(user,acct,meta={}){const tok=crypto.randomBytes(32).toString('hex');await store.put('session',{id:sha(tok),uid:user.id,acct,exp:Date.now()+1209600e3,created:Date.now(),ua:meta.ua,ipx:meta.ip?sha(meta.ip).slice(0,12):undefined});return tok}
const setCookie=(tok,secure)=>`op_s=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600${secure?'; Secure':''}`;
async function limited(key){const r=await store.get('rl',key);return r&&r.n>=10&&r.until>Date.now()}
async function strike(key){const r=(await store.get('rl',key))||{id:key,n:0};if(r.until&&r.until<Date.now())r.n=0;r.n++;r.until=Date.now()+9e5;await store.put('rl',r)}
async function addMember(acctId,uid,role){await store.put('member',{id:acctId+':'+uid,acct:acctId,uid,role,_idx:uid,created:Date.now()})}
async function acceptInvite(token,user){const inv=await store.get('invite',token);if(!inv||inv.exp<Date.now()||inv.email!==user.email)return null;await addMember(inv.acct,user.id,inv.role);await store.del('invite',token);return inv.acct}

async function handler(q,s){
 const proto=(q.headers['x-forwarded-proto']||'http').split(',')[0],host=q.headers['x-forwarded-host']||q.headers.host,secure=proto==='https';
 const BASE=E.BASE_URL||(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(String(host))?`${proto}://${host}`:'https://velour.money'),u=new URL(q.url,BASE),p=u.pathname.replace(/\/+$/,'')||'/',M=q.method;
 const H={'x-frame-options':'DENY','x-content-type-options':'nosniff','referrer-policy':'same-origin','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=(self "https://secure.nmi.com")','cross-origin-opener-policy':'same-origin','content-security-policy':"base-uri 'none'; object-src 'none'; frame-ancestors 'none'",'content-security-policy-report-only':"default-src 'self'; script-src 'self' 'unsafe-inline' https://secure.nmi.com https://*.nmi.com https://js.tagadapay.com https://pay.google.com https://applepay.cdn-apple.com https://www.paypal.com; frame-src https://secure.nmi.com https://*.nmi.com https://pay.google.com https://www.paypal.com https://*.tagadapay.com; connect-src 'self' https:; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action 'self' https://secure.nmi.com https://*.nmi.com; report-uri /csp-report",...(secure?{'strict-transport-security':'max-age=31536000'}:{})};
 const LOCKED=/^\/(dashboard|login|signup|logout)/.test(p),ENFORCE={};
 const csp=(t)=>{const n=crypto.randomBytes(16).toString('base64'),hs=new Set();t=t.replace(/<script(?![^>]*\bnonce=)/g,'<script nonce="'+n+'"').replace(/\son[a-z]+=("([^"]*)"|'([^']*)')/g,(m,_,x,y)=>{const v=(x!==undefined?x:y).replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');hs.add("'sha256-"+crypto.createHash('sha256').update(v).digest('base64')+"'");return m});
  return [t,"default-src 'self'; script-src 'nonce-"+n+"' 'unsafe-hashes' "+[...hs].join(' ')+"; script-src-attr 'unsafe-hashes' "+[...hs].join(' ')+"; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'"]};
 const send=(c,t,h={})=>{let X={};if(LOCKED&&typeof t==='string'&&!(h['content-type']||'').includes('json')){const r=csp(t);t=r[0];X={'content-security-policy':r[1]}}s.writeHead(c,{'content-type':'text/html; charset=utf-8',...H,...X,...h});s.end(t)},json=(c,o)=>send(c,JSON.stringify(o),{'content-type':'application/json'});
 const go=(loc,h={})=>{s.writeHead(303,{location:loc,...H,...h});s.end()};
 try{
 if(M==='POST'&&q.headers.origin&&new URL(q.headers.origin).host!==host)return send(403,'Cross-site request blocked');
 const bearer=()=>(q.headers.authorization||'').replace('Bearer ','');
 const merchantByKey=async()=>{const k=bearer();return k?await store.byIdx('merchant',sha(k)):null};

 // ----- receipt and invoice request -----
 let mm=p.match(/^\/receipt\/(\w+)$/);if(mm){const x=await store.get('payment',mm[1]);if(!x||x.status==='pending'||x.practice)return send(404,'Not found');const mer=await store.get('merchant',x.merchant);return send(200,CON.receipt(ui.head,mer||{name:'Receipt'},x))}
 mm=p.match(/^\/receipt\/(\w+)\.pdf$/);if(mm){const x=await store.get('payment',mm[1]);if(!x||x.status==='pending'||x.practice)return send(404,'Not found');const mer=await store.get('merchant',x.merchant);const pdf=CON.pdf(mer||{name:'Receipt'},x);s.writeHead(200,{'content-type':'application/pdf','content-disposition':'inline; filename="receipt-'+x.id+'.pdf"',...H});return s.end(pdf)}
 mm=p.match(/^\/pay\/(\w+)\/invoice$/);if(mm){const x=await store.get('payment',mm[1]);if(!x||x.status==='paid')return send(404,'Not found');const mer=await store.get('merchant',x.merchant);if(M==='GET')return send(200,CON.invoicePage(ui.head,mer,x,'',''));
  const f=parse(await readBody(q)),em=String(f.email||'').trim().toLowerCase();if(await limited('inv:'+clientIp(q)))return send(429,'Too many tries.');await strike('inv:'+clientIp(q));if(!emailOk(em))return send(400,CON.invoicePage(ui.head,mer,x,'','Type a real email.'));x.email=x.email||em;x.note=String(f.note||'').slice(0,300);x.invoice_requested=Date.now();await store.put('payment',x);alertOwners(x.acct,'invoice asked',`${em} asked for an invoice or bank transfer for ${(x.amount/100).toFixed(2)} ${x.currency} (${x.id}).${x.note?' Note: '+x.note:''}`);return send(200,CON.invoicePage(ui.head,mer,x,'Sent. The store will contact you.',''))}
 // ----- public: checkout page -----
 let m=p.match(/^\/pay\/(\w+)$/);
 if(m){const x=await store.get('payment',m[1]);if(!x)return send(404,'Not found');const mer=await store.get('merchant',x.merchant);
  if(M==='GET'&&!x.viewed_at&&x.status==='pending'){x.viewed_at=Date.now();await store.put('payment',x)}
  if(M==='POST'&&!x.started_at)x.started_at=Date.now();
  if(M==='POST'){if(x.bank||(x.status!=='pending'&&x.status!=='failed'))return go(`/pay/${x.id}`);
   {const lk=await store.get('rl','lock:'+x.id);if(lk&&lk.until>Date.now())return go(`/pay/${x.id}`);await store.put('rl',{id:'lock:'+x.id,n:0,until:Date.now()+2e4})}
   const f=parse(await readBody(q));if(!x.email&&emailOk(String(f.email||'').trim()))x.email=String(f.email).trim().toLowerCase();if(f.name&&!x.name)x.name=String(f.name).slice(0,80);
   const ip=clientIp(q),rk='att:'+ip,rec=(await store.get('rl',rk))||{id:rk,times:[],fails:[]},rsk=lib.risk({amount:x.amount,country:x.country,email:x.email,ip,rec},rcfg(mer.risk,x.currency));
   rec.times=[...rec.times.filter(t=>t>Date.now()-6e5),Date.now()];rec.fails=rec.fails.filter(t=>t>Date.now()-6e5);
   const ek='atte:'+sha(String(x.email||'').toLowerCase()),recE=(await store.get('rl',ek))||{id:ek,times:[],fails:[]},rskE=lib.risk({amount:x.amount,country:x.country,email:x.email,ip,rec:recE},rcfg(mer.risk,x.currency));recE.times=[...recE.times.filter(t=>t>Date.now()-6e5),Date.now()];recE.fails=recE.fails.filter(t=>t>Date.now()-6e5);await store.put('rl',recE);if(rskE.decision==='block'&&rsk.decision!=='block'){rsk.decision='block';rsk.flags=[...rsk.flags,'email: '+rskE.flags.join(', ')]}
   if(rsk.decision==='block'){x.risk=rsk;await store.put('rl',rec);await store.put('payment',x);return send(429,ui.checkout(x,mer,{notice:'This payment was paused for your safety. Wait a few minutes and try again, or contact the store.'}))}
   const t=await acq.tokenize(f);let r={ok:false};if(t.ok)r=await acq.charge(t.token,t.last4,x.amount,false);
   x.status=r.ok?'paid':'failed';x.method='card';if(!r.ok)x.fail_reason=r.reason||'Card declined';x.ref=r.ref;x.last4=t.last4;x.risk=rsk;if(!r.ok)rec.fails.push(Date.now());await store.put('rl',rec);
   if(r.ok&&x.mode==='subscription'){const id=rid('sub_');await store.put('sub',{id,acct:x.acct,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval,interval_ms:x.interval_ms,token:t.token,last4:t.last4,email:x.email,status:'active',next:Date.now()+stepMs(x),tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid',ref:r.ref}],created:Date.now()});x.subscription=id}
   await store.put('payment',x);if(r.ok)await recordCustomer(x);await hook(x,r.ok?'payment.paid':'payment.failed',{subscription:x.subscription,tax:x.tax,subtotal:x.subtotal,currency:x.currency,risk:x.risk&&x.risk.decision});
   return go(x.return_url?join(x.return_url,`pay_id=${x.id}&status=${x.status}`):`/pay/${x.id}`)}
  if(x.needs_next&&x.status==='pending'){const ok=await openCheckout(x,mer,(x.ci||0)+1,BASE);x.needs_next=undefined;if(!ok){x.status='failed';await store.put('payment',x);await hook(x,'payment.failed')}else await store.put('payment',x)}
  if(x.bank_form&&x.status==='pending')return send(200,ui.nmiForm(x,mer));
  if(x.bank_tagada&&x.status==='pending')return send(200,ui.tagadaForm(x,mer));
  if(x.bank&&x.status==='failed')return send(200,ui.notice('This payment did not go through. Please go back to the store and try again.'));
  if(x.bank==='manual'&&x.status==='pending')return send(200,ui.manual(x,mer));
  if(x.bank_url&&x.status==='pending'){s.writeHead(302,{location:x.bank_url,...H});return s.end()}
  if(x.status==='paid'){if(x.escrow){if(escrow.sync(x))await store.put('payment',x);return send(200,ui.done(x,mer,`${BASE}/e/${x.id}/${etok(x.id)}`))}return send(200,ui.done(x,mer))}
  return send(200,ui.checkout(x,mer))}

 // ----- Shopify: order webhook (signed with that store's own secret) and the customer's "find my order" page -----
 if((m=p.match(/^\/shopify\/hook\/(\w+)$/))&&M==='POST'){const mer=await store.get('merchant',m[1]),raw=await readBody(q);if(!mer||!mer.shopify)return send(404,'no');
  let sc;try{sc=await shopCfg(mer)}catch{return send(200,'no token')}if(!shopify.verify(raw,q.headers['x-shopify-hmac-sha256'],sc.secret))return send(401,'bad signature');
  const wid=q.headers['x-shopify-webhook-id']||sha(raw);if(!(await store.once('shopevent',mer.id+':'+wid)))return send(200,'dup');
  let o;try{o=JSON.parse(raw)}catch{return send(400,'bad')}
  const gw=(o.payment_gateway_names||[]).map(v=>String(v).toLowerCase()),want=String(mer.shopify.method||'').toLowerCase();
  if(String(o.financial_status)!=='pending'||(want&&!gw.includes(want)))return send(200,'ignored');
  const gid=o.admin_graphql_api_id||`gid://shopify/Order/${o.id}`;if((await store.list('payment',mer.acct)).some(x=>x.shopify&&x.shopify.gid===gid))return send(200,'dup');
  const cur=String(o.currency||o.presentment_currency||'').toUpperCase();if(!lib.CURRENCIES.includes(cur))return send(200,'ignored');
  const r=await makeSession(mer,{amount:lib.toMinor(o.total_price,cur),currency:cur,order_id:String(o.name||o.order_number||o.id),email:o.email||o.contact_email,name:o.billing_address&&o.billing_address.name,country:o.billing_address&&o.billing_address.country_code,description:'Order '+(o.name||o.id)},BASE,{noTax:true,extra:{shopify:{gid,name:o.name}}});
  if(r.code===200){const prac=!(await store.get('payment',r.body.id)).chain.length;await shopify.note(sc,gid,(prac?'Velour PRACTICE pay link (connect a bank to take real payments): ':'Velour pay link: ')+r.body.url).catch(()=>{});
   const em=o.email||o.contact_email;if(em&&!prac)mail.send({to:em,subject:`Pay for your order ${o.name||''}`.trim(),text:`Thank you for your order. Pay securely here: ${r.body.url}`,html:mail.wrap('Pay for your order',`<p>Thank you for your order ${mail.esc(o.name||'')}. Your order is held until you pay.</p>`,{url:r.body.url,label:'Pay now'})}).catch(()=>{})}
  return send(200,r.code===200?'ok':'not created')}
 // one-click connect: Shopify sends the owner back here after pressing Approve
 if(p==='/shopify/callback'&&M==='GET'){const st=await store.get('shopstate',String(u.searchParams.get('state')||'x').replace(/\W/g,'')),bad=t=>send(400,ui.notice(t));
  if(!st||st.exp<Date.now()||!E.SHOPIFY_CLIENT_ID||!shopify.verifyQuery(u.searchParams,E.SHOPIFY_CLIENT_SECRET)||u.searchParams.get('shop')!==st.shop)return bad('This connect link expired. Go back to Velour and press Connect Shopify again.');
  await store.del('shopstate',st.id);const mer=await store.get('merchant',st.merchant);if(!mer||mer.acct!==st.acct)return bad('Store not found.');
  try{const tk=await shopify.exchange(st.shop,String(u.searchParams.get('code')||''),E.SHOPIFY_CLIENT_ID,E.SHOPIFY_CLIENT_SECRET),c={shop:st.shop,token:tk.token};await shopify.register(c,`${BASE}/shopify/hook/${mer.id}`);const name=await shopify.check(c).catch(()=>st.shop);
   mer.shopify={shop:st.shop,name,method:'Velour',cfg:lib.enc(JSON.stringify(tk)),since:Date.now()};await store.put('merchant',mer)}catch(e){return bad(e.message)}
  return go('/dashboard?tab=connect')}
 if((m=p.match(/^\/s\/(\w+)$/))){const mer=await store.get('merchant',m[1]);if(!mer||!mer.shopify)return send(404,ui.notice('This page is not available.'));
  if(M==='POST'){const f=parse(await readBody(q)),key='shop:'+clientIp(q);if(await limited(key))return send(429,ui.shopLookup(mer,'Too many tries. Wait a few minutes.'));
   const n=String(f.order||'').replace(/^#/,'').trim(),em=String(f.email||'').trim().toLowerCase();
   const x=(await store.list('payment',mer.acct)).filter(z=>z.merchant===mer.id&&z.shopify&&String(z.order||'').replace(/^#/,'')===n&&z.email&&z.email===em).sort((a,b)=>b.created-a.created)[0];
   if(!x){await strike(key);return send(404,ui.shopLookup(mer,'We could not find that order. Check the order number and email.'))}
   if(x.status==='paid')return send(200,ui.notice('This order is already paid. Thank you.'));return go('/pay/'+x.id)}
  return send(200,ui.shopLookup(mer,''))}
 // ----- public payment links: anyone with the link can pay, no store needed -----
 if((m=p.match(/^\/e\/(pay_\w+)\/(\w+)$/))){const x=await store.get('payment',m[1]);if(!x||!x.escrow||!tokOk(x.id,m[2]))return send(404,ui.notice('This link is not valid.'));const mer=await store.get('merchant',x.merchant);
  if(escrow.sync(x))await store.put('payment',x);
  if(M==='POST'){const f=parse(await readBody(q));if(f.do==='release')escrow.release(x,'buyer');else if(f.do==='dispute')escrow.dispute(x,f.reason);else return send(400,ui.notice('Not allowed.'));await store.put('payment',x);await hook(x,'payment.escrow.'+x.escrow.state);return go(`/e/${x.id}/${m[2]}`)}
  return send(200,ui.escrowPage(x,mer,m[2]))}
 if((m=p.match(/^\/l\/(\w+)$/))){const l=await store.get('link',m[1]);if(!l||!l.active)return send(404,ui.notice('This payment link is not active.'));const mer=await store.get('merchant',l.merchant);
  if(M==='POST'){const f=parse(await readBody(q));const r=await makeSession(mer,{amount:l.amount,currency:l.currency,description:l.name,order_id:l.name,escrow_days:l.escrow_days,mode:l.interval?'subscription':'payment',interval:l.interval,email:f.email,name:f.name,country:f.country},BASE);if(r.code!==200)return send(r.code,ui.link(l,mer,r.body.error));return go(`/pay/${r.body.id}`)}
  return send(200,ui.link(l,mer,''))}
 // ----- API for stores (Bearer key). Each key belongs to one store in one account. -----
 if(p==='/v1/sessions'&&M==='POST'){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const ik=String(q.headers['idempotency-key']||'').slice(0,100);let idk;if(ik){idk='idem:'+mer.id+':'+sha(ik);let old=await store.get('idem',idk);if(old&&old.at>Date.now()-864e5)return json(old.code,old.body);if(!(await store.once('idemclaim',idk+':'+Math.floor(Date.now()/6e4)))){await new Promise(r=>setTimeout(r,1500));old=await store.get('idem',idk);if(old)return json(old.code,old.body);return json(409,{error:'same request is still running'})}}
  const r=await makeSession(mer,parse(await readBody(q)),BASE);if(idk&&r.code===200)await store.put('idem',{id:idk,at:Date.now(),code:r.code,body:r.body});return json(r.code,r.body)}
 if((m=p.match(/^\/v1\/payments\/(\w+)\/refund$/))&&M==='POST'){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const x=await store.get('payment',m[1]);if(!x||x.merchant!==mer.id)return json(404,{error:'not found'});if(x.status!=='paid')return json(400,{error:'not refundable',status:x.status});
  try{await doRefund(x)}catch(e){return json(502,{error:e.message})}return json(200,{id:x.id,status:x.status})}
 if(p.startsWith('/v1/subscriptions')){const mer=await merchantByKey();if(!mer)return json(401,{error:'bad api key'});
  const strip=({token,acct,...r})=>r;const mt=p.match(/^\/v1\/subscriptions\/(\w+)(\/cancel)?$/);
  if(!mt)return json(200,(await store.list('sub',mer.acct)).filter(z=>z.merchant===mer.id).map(strip));
  const sb=await store.get('sub',mt[1]);if(!sb||sb.merchant!==mer.id)return json(404,{error:'not found'});
  if(mt[2]&&M==='POST')await doCancel(sb,'merchant');return json(200,strip(sb))}
 async function openCheckout(x,mer,start,BASE){const a=await store.get('account',x.acct),L=banksOf(a);
  for(let i=start;i<(x.chain||[]).length;i++){const b=L.find(z=>z.id===x.chain[i]),ad=b&&adapters.get(b.name);if(!ad)continue;
   try{const c=await ad.checkout(JSON.parse(lib.dec(b.cfg)),x,mer.name,BASE,{returnUrl:`${BASE}/bank/return/${x.acct}/${b.id}/${x.id}`});
    x.bank=ad.name;x.bank_id=b.id;x.ci=i;x.bank_session=c.id;x.bank_url=c.url||undefined;x.bank_form=c.form||undefined;x.bank_tagada=c.tagada||undefined;x.bank_tok=c.tok||undefined;x.bank_own=c.own||undefined;x.bank_country=c.country||undefined;x.manual=c.manual||undefined;x.attempts=[...(x.attempts||[]),{bank:b.id,at:Date.now()}];return true}
   catch(e){x.last_err=e.message;x.attempts=[...(x.attempts||[]),{bank:b.id,at:Date.now(),error:String(e.message).slice(0,200)}]}}
  return false}
 // a gateway said no: if the chain has another gateway, the next time the customer opens the payment page it moves there
 async function declined(x){if(((x.chain||[]).length-1)>(x.ci||0)){x.needs_next=true;await store.put('payment',x);return}x.status='failed';await store.put('payment',x);await hook(x,'payment.failed')}
 RESCUE=async sb=>{const mer=await store.get('merchant',sb.merchant);if(!mer)return '';const r=await makeSession(mer,{amount:sb.amount,currency:sb.currency,email:sb.email,description:'Update card for membership',order_id:'renewal '+sb.id},E.BASE_URL||'https://velour.money',{noTax:true});return r.code===200?r.body.url:''};
 async function makeSession(mer,b,BASE,opts={}){
  const cur=String(b.currency||'AUD').toUpperCase();if(!lib.CURRENCIES.includes(cur))return {code:400,body:{error:'unsupported currency'}};
  const a0=Math.round(+b.amount),min=Math.max(1,lib.toMinor('0.50',cur));if(!(a0>=min&&a0<=99999999999))return {code:400,body:{error:'amount must be in the currency\'s smallest unit (cents), at least 0.50'}};
  const t=opts.noTax?{subtotal:a0,tax:0,rate:0,total:a0}:lib.tax(a0,mer.tax,b.country,b.state),amount=t.total,country=b.country?String(b.country).toUpperCase().slice(0,2):undefined;
  const rsk=lib.risk({amount,country,email:b.email},rcfg(mer.risk,cur));if(rsk.flags.includes('blocked country')||rsk.flags.includes('above your limit'))return {code:403,body:{error:'blocked by your safety rules: '+rsk.flags.join(', ')}};
  const id=rid('pay_'),x={id,acct:mer.acct,merchant:mer.id,amount,subtotal:t.subtotal,tax:t.tax,tax_rate:t.rate,currency:cur,country,description:b.description?String(b.description).slice(0,120):undefined,order:b.order_id==null?undefined:String(b.order_id).slice(0,100),return_url:cleanUrl(b.return_url)||cleanUrl(mer.brand&&mer.brand.return_url),webhook_url:cleanUrl(b.webhook_url),status:'pending',created:Date.now(),mode:b.mode==='subscription'?'subscription':'payment',interval:INTERVALS[b.interval]?b.interval:undefined,interval_ms:(E.ALLOW_FAST_INTERVAL==='1'&&b.interval_ms)?+b.interval_ms:undefined,email:b.email&&emailOk(String(b.email).trim())?String(b.email).trim().toLowerCase():undefined,name:b.name?String(b.name).slice(0,80):undefined};
  Object.assign(x,opts.extra||{});if(b.escrow_days&&b.mode!=='subscription'){const d=Math.round(+b.escrow_days);if(d>=1&&d<=90)x.escrow={days:d}}const acc=await store.get('account',mer.acct);x.chain=routeChain(acc,amount,cur);
  if(x.chain.length){if(!(await openCheckout(x,mer,0,BASE)))return {code:502,body:{error:x.last_err||'No connected bank could start this payment.'}}}else x.practice=true;
  await store.put('payment',x);return {code:200,body:{id,url:`${BASE}/pay/${id}`,subtotal:t.subtotal,tax:t.tax,total:amount}}}
 async function recordCustomer(x,extra={}){if(!x.email)return;const cid=x.acct+':'+sha(x.email).slice(0,16),now=Date.now(),c=(await store.get('customer',cid))||{id:cid,acct:x.acct,email:x.email,name:'',first:now,orders:0,spent:{}};
  c.orders++;c.spent[x.currency]=(c.spent[x.currency]||0)+x.amount;c.last_at=now;c.created=now;if(x.name||extra.name)c.name=x.name||extra.name||c.name;if(x.country||extra.country)c.country=x.country||extra.country;if(x.last4)c.last4=x.last4;await store.put('customer',c)}
 async function unrecordCustomer(x){if(!x.email)return;const c=await store.get('customer',x.acct+':'+sha(x.email).slice(0,16));if(!c)return;c.spent[x.currency]=Math.max(0,(c.spent[x.currency]||0)-x.amount);c.refunded=(c.refunded||0)+1;await store.put('customer',c)}
 async function doRefund(x){const bk=x.bank&&await bankFor(x.acct,x.bank_id);await (bk&&x.pi?bk.ad.refund(bk.cfg,x.pi):acq.refund(x));x.status='refunded';x.refunded_at=Date.now();await store.put('payment',x);await unrecordCustomer(x);await hook(x,'payment.refunded')}
 async function doCancel(sb,reason){if(sb.status==='canceled')return;const bk=sb.bank_sub&&await bankFor(sb.acct,sb.bank_id);if(bk)await bk.ad.cancelSub(bk.cfg,sb.bank_sub).catch(()=>{});sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason})}

 async function applyBankEvent(acctId,bankId,ev){
  const bySub=async id=>{const z=await store.byIdx('sub',id);return z&&z.acct===acctId?z:null},mine=x=>x&&x.acct===acctId;
  if(ev.type==='paid'){const x=await store.get('payment',ev.pay_id);if(mine(x)&&(x.bank_id||'main')===(bankId||'main')&&x.status!=='paid'){x.status='paid';x.ref=ev.ref;x.pi=ev.pi;x._idx=ev.pi||undefined;if(ev.name&&!x.name)x.name=ev.name;if(ev.country&&!x.country)x.country=ev.country;
    if(ev.sub||(ev.vault&&x.mode==='subscription')){const id=rid('sub_');await store.put('sub',{id,bank_id:bankId,vault:ev.sub?undefined:{bank:bankId,id:ev.vault,customer:ev.customer},acct:x.acct,merchant:x.merchant,order:x.order,amount:x.amount,currency:x.currency,interval:x.interval||'month',bank:!!ev.sub,bank_sub:ev.sub,_idx:ev.sub,last4:ev.last4||'card',email:x.email,status:'active',next:Date.now()+stepMs(x),tries:0,webhook_url:x.webhook_url,invoices:[{at:Date.now(),amount:x.amount,status:'paid'}],created:Date.now()});x.subscription=id}
    await store.put('payment',x);await recordCustomer(x);await hook(x,'payment.paid',{subscription:x.subscription,tax:x.tax,subtotal:x.subtotal,currency:x.currency})}}
  else if(ev.type==='failed'){const x=await store.get('payment',ev.pay_id);if(mine(x)&&x.status==='pending'&&(x.bank_id||'main')===bankId){x.fail_reason=String(ev.reason||'Declined').slice(0,120);await declined(x)}}
  else if(ev.type==='renewed'){const sb=await bySub(ev.sub);if(sb){sb.status='active';sb.next=Date.now()+stepMs(sb);sb.invoices.push({at:Date.now(),amount:ev.amount,status:'paid'});await store.put('sub',sb);await hook(sb,'invoice.paid',{subscription:sb.id})}}
  else if(ev.type==='renewal_failed'){const sb=await bySub(ev.sub);if(sb){sb.status='past_due';sb.tries=(sb.tries||0)+1;sb.invoices.push({at:Date.now(),amount:ev.amount,status:'failed'});await store.put('sub',sb);await hook(sb,'invoice.failed',{subscription:sb.id,attempt:sb.tries})}}
  else if(ev.type==='canceled'){const sb=await bySub(ev.sub);if(sb&&sb.status!=='canceled'){sb.status='canceled';await store.put('sub',sb);await hook(sb,'subscription.canceled',{subscription:sb.id,reason:ev.reason||'bank'})}}
  else if(ev.type==='refunded'){const x=await store.byIdx('payment',ev.pi);if(mine(x)&&x.status==='paid'){x.status='refunded';x.refunded_at=Date.now();await store.put('payment',x);await unrecordCustomer(x);await hook(x,'payment.refunded')}}
 }
 // ----- bank webhook: one address per gateway, checked with that gateway's own secret (the first gateway keeps the old address) -----
 if((m=p.match(/^\/bank\/webhook\/(\w+)(?:\/(\w+))?$/))&&M==='POST'){const acctId=m[1],bankId=m[2]||'main',bk=await bankFor(acctId,bankId),raw=await readBody(q);if(!bk)return send(404,'no bank');
  const ev=bk.ad.normalize(bk.cfg,raw,q.headers);if(ev.bad)return send(400,'bad signature');if(ev.id&&!(await store.once('bankevent',acctId+':'+bankId+':'+ev.id)))return send(200,'dup');
  await applyBankEvent(acctId,bankId,ev);return send(200,'ok')}
 // ----- Apple Pay file: the gateway gives the owner a file; Apple fetches it from the checkout address -----
 if(p==='/.well-known/apple-developer-merchantid-domain-association'&&M==='GET'){const rec=await store.get('applefile',String(q.headers.host||'').toLowerCase().replace(/[^\w.:-]/g,''));if(!rec)return send(404,'Not found');s.writeHead(200,{'content-type':'text/plain','cache-control':'public,max-age=300'});return s.end(rec.content)}
 // ----- wallets on the TagadaPay card page: asks TagadaPay which are switched on; nothing shows until they are -----
 if((m=p.match(/^\/pay\/(\w+)\/wallets$/))&&M==='GET'){const x=await store.get('payment',m[1]),none=()=>json(200,{apple:null,google:null});if(!x||x.status!=='pending'||!x.bank_tagada||!x.bank_id)return none();
  const bk=await bankFor(x.acct,x.bank_id),mer=await store.get('merchant',x.merchant);if(!bk||!bk.ad.wallets)return none();let w;try{w=await bk.ad.wallets(bk.cfg,String(q.headers.host||'').split(':')[0])}catch{return none()}
  return json(200,{...w,name:mer&&mer.name||'Store',country:bk.cfg.c.country||'US',amount:x.amount,currency:x.currency})}
 // ----- own Apple Pay: Apple wants the store's server to prove itself with the account's own certificate -----
 if((m=p.match(/^\/pay\/(\w+)\/applesession$/))&&M==='POST'){const x=await store.get('payment',m[1]);if(!x||x.status!=='pending'||!x.bank_own||!x.bank_own.apple||!x.bank_id)return json(409,{error:'Apple Pay is not on.'});
  const f=JSON.parse((await readBody(q))||'{}'),bk=await bankFor(x.acct,x.bank_id);if(!bk||!bk.ad.appleSession)return json(409,{error:'Not available.'});
  try{return json(200,await bk.ad.appleSession(bk.cfg,String(f.url||''),String(q.headers['x-forwarded-host']||q.headers.host||'').split(':')[0]))}catch(e){return json(502,{error:'Apple Pay could not start.'})}}
 // ----- NMI wallet (Apple Pay, Google Pay): browser token in, one sale out -----
 if((m=p.match(/^\/pay\/(\w+)\/nmiwallet$/))&&M==='POST'){const x=await store.get('payment',m[1]);if(x){{const lk=await store.get('rl','lock:'+x.id);if(lk&&lk.until>Date.now())return json(409,{error:'already processing'});await store.put('rl',{id:'lock:'+x.id,n:0,until:Date.now()+3e4})}}if(!x||x.status!=='pending'||!(x.bank_tok||x.bank_own)||!x.bank_id)return json(409,{error:'This payment cannot take a wallet now.'});
  const f=JSON.parse((await readBody(q))||'{}'),kind=f.apple?'apple':f.google?'google':'',tok=String(f.token||f.apple||f.google||'').slice(0,20000);if(!tok)return json(400,{error:'Wallet details missing.'});if(kind&&!(x.bank_own&&x.bank_own[kind]))return json(409,{error:'That wallet is not on.'});x.started_at=x.started_at||Date.now();x.method=kind||'card';
  const rk='att:'+clientIp(q),rec=(await store.get('rl',rk))||{id:rk,times:[],fails:[]};rec.times=rec.times.filter(t=>t>Date.now()-6e5);rec.fails=rec.fails.filter(t=>t>Date.now()-6e5);if(rec.fails.length>=6||rec.times.length>=20)return json(429,{error:'Too many tries. Wait a few minutes.'});rec.times.push(Date.now());
  const bk=await bankFor(x.acct,x.bank_id);if(!bk||!bk.ad.chargeToken)return json(409,{error:'Gateway not available.'});
  let r;try{r=kind?await bk.ad.chargeWallet(bk.cfg,x,kind,tok):await bk.ad.chargeToken(bk.cfg,x,tok)}catch(e){r={ok:false,text:e.message}}
  if(r.ok)await applyBankEvent(x.acct,x.bank_id,{type:'paid',pay_id:x.id,ref:r.ref,pi:r.ref});else{rec.fails.push(Date.now());await applyBankEvent(x.acct,x.bank_id,{type:'failed',pay_id:x.id,reason:r.text})}
  await store.put('rl',rec);const y=await store.get('payment',x.id);return json(200,{next:y.status==='pending'&&y.needs_next?`/pay/${y.id}`:y.status!=='pending'&&y.return_url?join(y.return_url,`pay_id=${y.id}&status=${y.status}`):`/pay/${y.id}`,status:y.status,error:r.ok?undefined:String(r.text||'Declined').slice(0,120)})}
 // ----- TagadaPay: the browser tokenizes the card, Velour charges it ----- 
 if(p==='/tagada.js'&&M==='GET'){s.writeHead(200,{'content-type':'text/javascript','cache-control':'public,max-age=3600',...H});return s.end(TAGADA_JS)}
 if((m=p.match(/^\/pay\/(\w+)\/tagada$/))&&M==='POST'){const x=await store.get('payment',m[1]);if(x){{const lk=await store.get('rl','lock:'+x.id);if(lk&&lk.until>Date.now())return json(409,{error:'already processing'});await store.put('rl',{id:'lock:'+x.id,n:0,until:Date.now()+3e4})}}if(!x||x.status!=='pending'||!x.bank_tagada||!x.bank_id)return json(409,{error:'This payment cannot take a card now.'});
  const f=parse(await readBody(q)),tok=String(f.tagadaToken||'').slice(0,8000);if(!tok)return json(400,{error:'Card details missing.'});
  if(!x.email&&emailOk(String(f.email||'').trim()))x.email=String(f.email).trim().toLowerCase();if(f.name&&!x.name)x.name=String(f.name).slice(0,80);
  const rk='att:'+clientIp(q),rec=(await store.get('rl',rk))||{id:rk,times:[],fails:[]};rec.times=rec.times.filter(t=>t>Date.now()-6e5);rec.fails=rec.fails.filter(t=>t>Date.now()-6e5);
  if(rec.fails.length>=6||rec.times.length>=20)return json(429,{error:'Too many tries. Wait a few minutes.'});rec.times.push(Date.now());
  const bk=await bankFor(x.acct,x.bank_id);if(!bk||!bk.ad.charge)return json(409,{error:'Gateway not available.'});
  const ret=`${BASE}/bank/return/${x.acct}/${x.bank_id}/${x.id}`;let r;try{r=await bk.ad.charge(bk.cfg,x,tok,ret)}catch(e){r={state:'failed',text:e.message}}
  if(r.ref){x.tagada_pay=r.ref}await store.put('payment',x);
  if(r.state==='paid')await applyBankEvent(x.acct,x.bank_id,{type:'paid',pay_id:x.id,ref:r.ref,pi:r.ref,vault:r.vault,customer:r.customer,last4:r.last4});
  else if(r.state==='failed'){rec.fails.push(Date.now());await applyBankEvent(x.acct,x.bank_id,{type:'failed',pay_id:x.id,reason:r.text})}
  await store.put('rl',rec);
  if(r.state==='action')return json(200,{next:r.url});
  const y=await store.get('payment',x.id);return json(200,{next:y.status==='pending'&&y.needs_next?`/pay/${y.id}`:y.status!=='pending'&&y.return_url?join(y.return_url,`pay_id=${y.id}&status=${y.status}`):`/pay/${y.id}`,status:y.status,error:r.state==='failed'?String(r.text||'Declined').slice(0,120):undefined})}
 // ----- customer comes back from a card-form gateway (NMI): finish the payment with the one-time token -----
 if((m=p.match(/^\/bank\/return\/(\w+)\/(\w+)\/(\w+)$/))&&M==='GET'){const [,acctId,bankId,payId]=m,tok=String(u.searchParams.get('token-id')||u.searchParams.get('token')||'').slice(0,200),x=await store.get('payment',payId);
  if(x&&x.acct===acctId&&x.bank_id===bankId&&x.bank_tagada&&x.tagada_pay){if(x.status==='pending'){const bk=await bankFor(acctId,bankId);let r={state:'pending'};try{r=await bk.ad.poll(bk.cfg,x.tagada_pay)}catch{}
   if(r.state==='paid')await applyBankEvent(acctId,bankId,{type:'paid',pay_id:x.id,ref:r.ref||x.tagada_pay,pi:r.ref||x.tagada_pay});else if(r.state==='failed')await applyBankEvent(acctId,bankId,{type:'failed',pay_id:x.id,reason:r.text})}
   const y=await store.get('payment',payId);return go(y.status!=='pending'&&y.return_url?join(y.return_url,`pay_id=${y.id}&status=${y.status}`):`/pay/${y.id}`)}
  if(!x||x.acct!==acctId||x.bank_id!==bankId||!tok)return send(404,'Not found');
  if(x.status==='pending'){const bk=await bankFor(acctId,bankId);if(bk&&bk.ad.complete&&await store.once('bankevent',acctId+':'+bankId+':tok:'+tok)){
   let r;try{r=await bk.ad.complete(bk.cfg,tok)}catch(e){r={ok:false,text:e.message}}
   if(r.ok&&((r.orderid&&r.orderid!==x.id)||(r.amount&&Math.abs(parseFloat(r.amount)-lib.fromMinor(x.amount,x.currency))>0.001)))r={ok:false,text:'amount mismatch'};
   await applyBankEvent(acctId,bankId,r.ok?{type:'paid',pay_id:x.id,ref:r.ref,pi:r.ref,vault:r.vault,last4:r.last4}:{type:'failed',pay_id:x.id,reason:r.text})}}
  const y=await store.get('payment',payId);return go(y.status!=='pending'&&y.return_url?join(y.return_url,`pay_id=${y.id}&status=${y.status}`):`/pay/${y.id}`)}

 // ----- timers: Vercel Cron calls this daily; locally a timer does it -----
 if(p==='/.well-known/security.txt'){s.writeHead(200,{'content-type':'text/plain',...H});return s.end('Contact: mailto:hello@velour.money\nExpires: 2027-12-31T00:00:00.000Z\nPreferred-Languages: en\nCanonical: https://velour.money/.well-known/security.txt\n')}
 if(p==='/csp-report'&&M==='POST'){const r=(await readBody(q)).slice(0,600);console.log('CSP-REPORT '+r);return send(204,'')}
 if(p==='/api/cron'){if(!E.CRON_SECRET||bearer()!==E.CRON_SECRET)return send(401,'no');if(new Date().getUTCDay()===1)for(const ac of await store.list('account',null,500)){if((ac.letter_at||0)>Date.now()-5*864e5)continue;ac.letter_at=Date.now();await store.put('account',ac);const L=CON.letter({acct:ac,payments:await store.list('payment',ac.id,2000),customers:await store.list('customer',ac.id,2000),audit:await store.list('audit',ac.id,200),subs:await store.list('sub',ac.id,500)});alertOwners(ac.id,'weekly',L.text).catch(()=>{})}
 let sw=0;for(const ac of await store.list('account',null,500))sw+=await emailer.sweep(store,BASE,(x,y)=>x+':'+sha(y).slice(0,16),ac);return json(200,{billed:await billDue(),retried:await retryOutbox(),emails:sw})}
 if(p==='/v1/admin/bill'&&E.ADMIN_KEY&&u.searchParams.get('admin')===E.ADMIN_KEY&&E.ALLOW_TIME_TRAVEL==='1'){return json(200,{billed:await billDue(Date.now()+(+u.searchParams.get('advance_ms')||0)),retried:await retryOutbox(Date.now()+1e9)})}
 if(p==='/health')return json(200,{ok:true,db:store.kind});

 // ----- sign up / sign in -----
 const me=await auth(q);
 // ----- brand files and page -----
 if(p==='/brand'&&M==='GET')return send(200,ui2.brand());
 if((m=p.match(/^\/brand\/([a-z-]+)\.svg$/))&&M==='GET'){const svg=brand.files()[m[1]];if(!svg)return send(404,'Not found');s.writeHead(200,{'content-type':'image/svg+xml','cache-control':'public,max-age=86400'});return s.end(svg)}
 // ----- forgot password: a 6-digit code by email, 15 minutes, 5 tries, one use -----
 if(p==='/forgot'){if(M==='GET')return send(200,ui2.forgot());
  const f=parse(await readBody(q)),email=String(f.email||'').trim().toLowerCase(),ipk='ip:'+clientIp(q)+':fg';
  if(!emailOk(email))return send(400,ui2.forgot('Enter a valid email address.'));
  if(await limited(ipk))return send(429,ui2.forgot('Too many tries. Wait 15 minutes.'));await strike(ipk);
  if(!mail.enabled())return send(503,ui2.forgot('Password reset by email is not switched on for this site yet. Please contact the site owner.'));
  const user=await store.byIdx('user',email);
  if(user){const code=String(crypto.randomInt(100000,1000000));await store.put('reset',{id:sha('rs:'+email),h:sha(code+':'+email+':'+(process.env.ENC_KEY||'')),exp:Date.now()+9e5,tries:0});
   await mail.send({to:email,subject:'Your Velour code: '+code,text:`Your Velour code is ${code}. It works for 15 minutes. If you did not ask for it, ignore this email.`,html:mail.wrap('Your code',`<p>Use this code to choose a new password. It works for 15 minutes.</p><p style="font:400 38px/1 Georgia,serif;letter-spacing:.3em;margin:18px 0">${code}</p>`,{url:BASE+'/reset?email='+encodeURIComponent(email),label:'Enter the code'})})}
  return go('/reset?email='+encodeURIComponent(email))}
 if(p==='/reset'){if(M==='GET')return send(200,ui2.reset('',String(u.searchParams.get('email')||'').slice(0,120)));
  const f=parse(await readBody(q)),email=String(f.email||'').trim().toLowerCase(),code=String(f.code||'').replace(/\D/g,''),pw=String(f.password||''),bad=(c,m)=>send(c,ui2.reset(m,email)),rk='ip:'+clientIp(q)+':rs';
  if(await limited(rk))return bad(429,'Too many tries. Wait 15 minutes.');
  if(pw.length<10)return bad(400,'Use a password with at least 10 characters.');if(await SEC.pwned(pw))return bad(400,'That password was found in a public leak. Pick a different one.');
  const rec=await store.get('reset',sha('rs:'+email));
  if(!rec||rec.exp<Date.now()||rec.tries>=5){await strike(rk);return bad(400,'That code is not valid any more. Ask for a new one.')}
  rec.tries++;await store.put('reset',rec);
  const want=Buffer.from(rec.h),got=Buffer.from(sha(code+':'+email+':'+(process.env.ENC_KEY||'')));
  if(want.length!==got.length||!crypto.timingSafeEqual(want,got)){await strike(rk);return bad(400,'That code is not right.')}
  const user=await store.byIdx('user',email);if(!user)return bad(400,'That code is not valid any more. Ask for a new one.');
  user.pass=pwHash(pw);user.pwv=Date.now();await store.put('user',{...user,_idx:email});await store.del('reset',rec.id);
  return go('/login?reset=1')}
 const OPEN=!!E.OPEN_SIGNUP,fcodes=String(E.FOUNDER_CODES||'').split(',').map(x=>x.trim()).filter(Boolean);
 const ipk=()=>(q.headers['x-forwarded-for']||'').split(',')[0];
 const accessOk=async c=>{c=String(c||'').trim().toUpperCase();if(!c)return false;if(fcodes.map(x=>x.toUpperCase()).includes(c))return true;const r=await store.get('pinv',c);return !!(r&&!r.used)};
 const accessTake=async c=>{c=String(c||'').trim().toUpperCase();const r=await store.get('pinv',c);if(r&&!r.used){r.used=Date.now();await store.put('pinv',r)}};
 const gateOk=async(invite,access,email)=>{if(OPEN)return true;if(invite){const i=await store.get('invite',invite);return !!(i&&i.exp>Date.now()&&i.email===email)}return accessOk(access)};
 const makeUser=async d=>{if(!(await store.once('email',d.email)))return null;if(!d.invite&&d.access&&!(await store.once('pinvclaim',String(d.access).trim().toUpperCase()))){await store.del('email',d.email);return null}const user={id:rid('u_'),email:d.email,name:String(d.name||d.email.split('@')[0]).slice(0,60),pass:d.pass,created:Date.now(),verified:Date.now()};await store.put('user',{...user,_idx:d.email});
  let acctId=null;if(d.invite)acctId=await acceptInvite(d.invite,user);
  if(!acctId){const a={id:rid('a_'),name:String(d.workspace||user.name+"'s business").slice(0,60),owner:user.id,created:Date.now()};await store.put('account',a);await addMember(a.id,user.id,'owner');acctId=a.id}
  if(!d.invite&&d.access)await accessTake(d.access);return {user,acctId}};
 const sendCode=async(email,rec)=>{const code=String(crypto.randomInt(0,1e6)).padStart(6,'0');rec.h=sha(code+':'+email);rec.exp=Date.now()+9e5;rec.tries=0;rec.sent=Date.now();await store.put('vcode',rec);
  const r=await mail.send({to:email,subject:'Your Velour code: '+code,text:`Your Velour verification code is ${code}. It works for 15 minutes. If you did not ask for it, ignore this email.`,html:mail.wrap('Confirm your email',`<p>Your code is</p><p style="font-size:32px;letter-spacing:.3em;margin:8px 0"><b>${code}</b></p><p>It works for 15 minutes. If you did not ask for it, ignore this email.</p>`)});return r.ok};
 if(p==='/signup'||p==='/login'){const isUp=p==='/signup',inv=u.searchParams.get('invite')||'',code0=u.searchParams.get('code')||'';
  if(M==='GET'){let pre='';if(inv){const i=await store.get('invite',inv);if(i&&i.exp>Date.now())pre=i.email}
   return send(200,isUp?ui.signup('',inv,pre,code0):ui.login('',inv,pre,u.searchParams.get('reset')?'Password changed. Sign in with your new password.':''))}
  const f=parse(await readBody(q)),email=String(f.email||'').trim().toLowerCase(),invite=f.invite||'',access=f.access||'';
  const fail=(code,msg)=>send(code,(isUp?ui.signup:ui.login)(msg,invite,email,access));
  if(await limited('ip:'+ipk()+':'+email))return fail(429,'Too many tries. Wait 15 minutes.');
  if(!emailOk(email))return fail(400,'Enter a valid email address.');
  let user;
  if(isUp){const pw=String(f.password||'');if(await SEC.pwned(pw))return fail(400,'That password was found in a public leak. Pick a different one.');if(pw.length<10)return fail(400,'Use a password with at least 10 characters.');
   if(await store.byIdx('user',email))return fail(403,'Velour is invite only. Enter a valid invite code.');
   if(!(await gateOk(invite,access,email))){await strike('ip:'+ipk()+':'+email);return fail(403,invite?'This invite is for a different email, or it expired.':'Velour is invite only. Enter a valid invite code.')}
   const pend={id:email,email,name:String(f.name||email.split('@')[0]).slice(0,60),pass:pwHash(pw),workspace:String(f.workspace||'').slice(0,60),invite,access};
   if(OPEN){const r=await makeUser(pend);if(!r)return fail(400,'That email already has an account. Sign in instead.');return go('/dashboard',{'set-cookie':setCookie(await startSession(r.user,r.acctId),secure)})}
   if(!(await sendCode(email,pend)))return fail(503,'We could not send the email just now. Try again in a minute.');
   return send(200,ui.verify(email,''))}
  user=await store.byIdx('user',email);const key='ip:'+ipk()+':'+email;
  if(!user||!pwOk(String(f.password||''),user.pass)){await strike(key);if(user)await mfaAudit(user,'Wrong password',clientIp(q));return fail(401,'Email or password is not right.')}
  let acctId;if(invite)acctId=await acceptInvite(invite,user);
  const meta={ua:String(q.headers['user-agent']||'').slice(0,120),ip:clientIp(q)};
  if(user.mfa&&user.mfa.on){const mt=crypto.randomBytes(24).toString('hex');await store.put('mfa',{id:sha(mt),uid:user.id,acctId,meta,exp:Date.now()+3e5,tries:0});return go('/login/2fa',{'set-cookie':`op_m=${mt}; HttpOnly; SameSite=Strict; Path=/login; Max-Age=300${secure?'; Secure':''}`})}
  return go('/dashboard',{'set-cookie':setCookie(await finishLogin(user,acctId,meta),secure)})}
 if(p==='/login/2fa'){const mt=cookie(q,'op_m'),rec=mt&&await store.get('mfa',sha(mt));const page=(m)=>send(m?401:200,ui.head('Two-step')+`<div class=center><form class=card method=post action=/login/2fa><div class=brand><i></i>VELOUR</div><h1 class=serif style="font-size:30px">Two-step check</h1><p class=fine style="text-align:left">Type the 6 numbers from your app. Or one recovery code.</p>${m?`<div class=err>${m}</div>`:''}<label for=c>Code</label><input id=c name=code autocomplete=one-time-code autofocus required maxlength=14><button class=go>Continue</button></form></div>`);
  if(!rec||rec.exp<Date.now())return go('/login');if(M==='GET')return page('');
  const f=parse(await readBody(q));if(await limited('mfa:'+ipk()+':'+rec.uid))return send(429,'Too many tries. Wait 15 minutes.');
  const user=await store.get('user',rec.uid);if(!user||!user.mfa)return go('/login');rec.tries++;
  if(rec.tries>5){await store.del('mfa',rec.id);return go('/login')}await store.put('mfa',rec);
  const sec=lib.dec(user.mfa.secret),n=SEC.totpOk(sec,f.code);let good=false;
  if(n&&n>(user.mfa.last||0)){user.mfa.last=n;good=true}else if(SEC.useCode(user.mfa,f.code))good=true;
  if(!good){await strike('mfa:'+ipk()+':'+rec.uid);await mfaAudit(user,'Wrong two-step code',rec.meta.ip);return page('That code is not right.')}
  await store.put('user',user);await store.del('mfa',rec.id);return go('/dashboard',{'set-cookie':setCookie(await finishLogin(user,rec.acctId,rec.meta),secure)})}
 if(p==='/verify'||p==='/verify/resend'){if(M!=='POST')return go('/signup');const f=parse(await readBody(q)),email=String(f.email||'').trim().toLowerCase(),rec=await store.get('vcode',email);
  if(await limited('vc:'+ipk()+':'+email))return send(429,ui.verify(email,'Too many tries. Wait 15 minutes.'));
  if(!rec)return send(400,ui.verify(email,'That code expired. Start again from the sign up page.'));
  if(p==='/verify/resend'){if(Date.now()-rec.sent<30000)return send(429,ui.verify(email,'Please wait a few seconds before asking again.'));await strike('vc:'+ipk()+':'+email);const ok=await sendCode(email,rec);return send(ok?200:503,ui.verify(email,ok?'':'We could not send the email just now.',ok?'A new code is on its way.':''))}
  const c=String(f.code||'').replace(/\D/g,'');await strike('vc:'+ipk()+':'+email);rec.tries=(rec.tries||0)+1;
  if(rec.exp<Date.now()||rec.tries>5||sha(c+':'+email)!==rec.h){if(rec.tries>5||rec.exp<Date.now())await store.del('vcode',email);else await store.put('vcode',rec);return send(400,ui.verify(email,rec.tries>5||rec.exp<Date.now()?'That code expired. Start again.':'That code is not right.'))}
  await store.del('vcode',email);if(!(await gateOk(rec.invite,rec.access,email)))return send(403,ui.login('Velour is invite only.','',''));
  const r=await makeUser(rec);if(!r)return send(400,ui.login('That email already has an account. Sign in instead.','',email));
  return go('/dashboard',{'set-cookie':setCookie(await startSession(r.user,r.acctId),secure)})}
 let om;if((om=p.match(/^\/auth\/(google|apple)(\/callback)?$/))){const prov=om[1];if(!oauth.enabled(prov))return send(404,ui.notice('This sign-in is not turned on yet.'));
  if(!om[2]){if(M!=='POST')return go('/login');const f=parse(await readBody(q));if(await limited('oa:'+ipk()))return send(429,ui.login('Too many tries. Wait 15 minutes.','',''));await strike('oa:'+ipk());
   const st=crypto.randomBytes(18).toString('hex');await store.put('ost',{id:sha(st),prov,invite:String(f.invite||''),access:String(f.access||''),exp:Date.now()+6e5});
   return go(oauth.url(prov,BASE,st),{'set-cookie':`op_o=${st}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure?'; Secure':''}`})}
  const f=M==='POST'?parse(await readBody(q)):Object.fromEntries(u.searchParams),st=String(f.state||''),rec=await store.get('ost',sha(st));
  if(!rec||rec.exp<Date.now()||rec.prov!==prov||cookie(q,'op_o')!==st||!f.code)return send(400,ui.login('That sign-in link expired. Try again.','',''));await store.del('ost',rec.id);
  let w;try{w=await oauth.who(prov,BASE,String(f.code))}catch(e){return send(400,ui.login(e.message,'',''))}
  let user=await store.byIdx('user',w.email);
  if(!user){if(!(await gateOk(rec.invite,rec.access,w.email)))return send(403,ui.signup('Velour is invite only. Enter a valid invite code, then choose '+oauth.P[prov].label+' again.',rec.invite,'',rec.access));
   const r=await makeUser({email:w.email,name:w.name,pass:pwHash(crypto.randomBytes(24).toString('hex')),invite:rec.invite,access:rec.access});if(!r)return send(400,ui.login('Try again.','',''));return go('/dashboard',{'set-cookie':setCookie(await startSession(r.user,r.acctId),secure)})}
  let acctId;if(rec.invite)acctId=await acceptInvite(rec.invite,user);
  if(user.mfa&&user.mfa.on){const meta={ua:String(q.headers['user-agent']||'').slice(0,120),ip:clientIp(q)},mt=crypto.randomBytes(24).toString('hex');await store.put('mfa',{id:sha(mt),uid:user.id,acctId,meta,exp:Date.now()+3e5,tries:0});return go('/login/2fa',{'set-cookie':`op_m=${mt}; HttpOnly; SameSite=Strict; Path=/login; Max-Age=300${secure?'; Secure':''}`})}
  return go('/dashboard',{'set-cookie':setCookie(await startSession(user,acctId),secure)})}
 if(p==='/logout'){const t=cookie(q,'op_s');if(t)await store.del('session',sha(t));return go('/login',{'set-cookie':'op_s=; Max-Age=0; Path=/'})}
 if(p==='/'){return me&&!me.none?go('/dashboard'):send(200,ui2.home())}

 if(p==='/status')return send(200,ui.status());
 // ----- dashboard: everything below is limited to the signed-in person's current account -----
 if(p.startsWith('/dashboard')){
  if(!me)return send(401,ui.login('',''));
  if(me.none)return send(403,ui.login('You no longer have access to any workspace. Ask an owner for a new invite.',''));
  const{user,acct,role,accounts}=me,can=RL.can(role),canW=!!can.build,isOwner=role==='owner',wantJson=(q.headers.accept||'').includes('application/json');
  const STEP=['/dashboard/refund','/dashboard/payouts/save','/dashboard/payouts/paid','/dashboard/payouts/delete','/dashboard/bank/connect','/dashboard/mail/provider','/dashboard/store/settings','/dashboard/invite','/dashboard/store','/dashboard/roll','/dashboard/bank/toggle','/dashboard/bank/disconnect','/dashboard/team'];
  if(M==='POST'&&user.mfa&&user.mfa.on&&STEP.some(s=>p===s||p.startsWith(s+'/'))&&!((me.session.stepup||0)>Date.now()))return send(403,ui.head('Confirm')+`<div class=center><form class=card method=post action=/dashboard/security/confirm><div class=brand><i></i>VELOUR</div><h1 class=serif style="font-size:30px">Confirm it is you</h1><p class=fine style="text-align:left">This action moves money or keys. Type the 6 numbers from your app. Then do the action again. You stay confirmed for 10 minutes.</p><label for=c>Code</label><input id=c name=code autocomplete=one-time-code autofocus required maxlength=14><button class=go>Confirm</button></form></div>`);
  if(M==='POST'&&STEP.some(s=>p===s||p.startsWith(s+'/'))&&!(user.mfa&&user.mfa.on))alertOwners(acct.id,'sensitive action without two-step login','Action: '+p+' by '+user.email+'. Two-step login is off for this user.');
  const back=t=>go(`/dashboard?tab=${t}`),cback=(f,t)=>f&&typeof f.back==='string'&&f.back.startsWith(acct.id+':')?go('/dashboard/customer?id='+encodeURIComponent(f.back)):back(t),deny=()=>send(403,'You do not have permission to do that.');
  const view=async(tab,extra={})=>{
   if(tab==='hub'&&!extra.hostProjects){const fr=await store.get('account',acct.id),hp={};await Promise.all(((fr&&fr.hosts)||[]).map(async h=>{try{hp[h.provider]=await hosts.projects(h.provider,lib.dec(h.token))}catch{hp[h.provider]=[]}}));extra={...extra,hostProjects:hp}}
   if(tab==='emails'&&!extra.mailx){const fr=await store.get('account',acct.id);await emailer.sweep(store,BASE,(x,y)=>x+':'+sha(y).slice(0,16),fr);const c=emailer.cfgOf(fr),tpl={};Object.keys(emailer.EVENTS).forEach(k=>tpl[k]=emailer.tplOf(fr||{},k));extra={...extra,mailx:{design:emailer.dsn(fr),cfg:{storeName:fr&&fr.name,provider:c.provider||'velour',from:c.from,reply:c.reply,domain:c.domain,region:c.region},hasKey:!!(c.key),tpl,msgs:(await store.list('msg',acct.id,40))}}}
   const [payments,subs,merchants,mem,invs,customers,links]=await Promise.all([store.list('payment',acct.id),store.list('sub',acct.id),store.list('merchant',acct.id),store.list('member',acct.id),store.list('invite',acct.id),store.list('customer',acct.id),store.list('link',acct.id)]);
   const fresh=await store.get('account',acct.id),banks=(fresh?banksOf(fresh):[]).map(b=>{const ad=adapters.get(b.name);return {id:b.id,name:b.name,label:b.label||(ad&&ad.label)||b.name,mode:b.mode,since:b.since,on:b.on!==false,w:b.w||0,vault:!!(ad&&ad.vaultCapable)}}),routing=(fresh&&fresh.routing)||[],bankInfo=banks.find(b=>b.on)||null;
   if(tab==='security'&&!extra.secx0){const uu=await store.get('user',user.id);extra={...extra,secx:{user:uu,sessions:(await store.list('session',null,500)).filter(s=>s.uid===user.id&&s.exp>Date.now()),audit:await store.list('audit',acct.id,40),cur:me.session.id,...(extra.secx||{}),pending:(extra.secx||{}).pending||undefined}}}
   customers.sort((a,b)=>(b.last_at||0)-(a.last_at||0));
   const fs=String(extra.store||'');const F=tab!=='overview'&&fs&&fs!=='all'?fs:'';if(F){for(const [arr,fn] of [[payments,x=>x.merchant===F],[subs,x=>x.merchant===F],[customers,c=>!c.merchants||c.merchants.includes(F)],[links,x=>x.merchant===F]]){const k=arr.filter(fn);arr.length=0;arr.push(...k)}}
   const members=[];for(const mm of mem){const uu=await store.get('user',mm.uid);if(uu)members.push({uid:uu.id,name:uu.name,email:uu.email,role:mm.role,me:uu.id===user.id})}
   const fa=await store.get('account',acct.id);return ui.dash({splits:(fa&&fa.splits)||[],paidouts:tab==='payouts'?await store.list('payout',acct.id,300):[],prange:u.searchParams.get('range')==='all'?'all':'',pickM:extra.pick||u.searchParams.get('pick')||'',tab,user,acct,role,can,canW,isOwner,accounts,payments:payments.map(x=>{if(x.escrow)escrow.sync(x);return x}),subs:subs.map(({token,...r})=>r),merchants:merchants.map(m=>m.shopify?{...m,shopify:{shop:m.shopify.shop,name:m.shopify.name,method:m.shopify.method}}:m),members,invites:invs.filter(i=>i.exp>Date.now()),customers,links,bank:bankInfo,banks,routing,adapters,base:BASE,setup:(fresh&&fresh.setup)||null,hosts:((fresh&&fresh.hosts)||[]).map(h=>({id:h.id,provider:h.provider,who:h.who})),codes:(await store.list('pinv',acct.id)),ai:((fresh&&fresh.ai)||[]).map(c=>({id:c.id,provider:c.provider,label:c.label,model:c.model})),...extra})};
  if(M==='POST'&&p.startsWith('/dashboard/account/')){const f=parse(await readBody(q)),flash=async m=>send(200,await view_('account',{flash:m})),view_=(t,e)=>view(t,e);
   if(p==='/dashboard/account/name'){const n=String(f.name||'').trim().slice(0,60);if(!n)return await flash('Type your name.');await store.put('user',{...user,name:n,_idx:user.email});return await flash('Saved.')}
   if(p==='/dashboard/account/password'){SEC.log(store,acct.id,user.email,'Password changed',clientIp(q));if(!pwOk(String(f.current||''),user.pass))return await flash('Your current password is not right.');const pw=String(f.password||'');if(pw.length<10)return await flash('Use at least 10 characters.');if(await SEC.pwned(pw))return await flash('That password was found in a public leak. Pick a different one.');
    const nu={...user,pass:pwHash(pw),pwv:Date.now()};await store.put('user',{...nu,_idx:user.email});const t=await startSession(nu,acct.id);return go('/dashboard?tab=account',{'set-cookie':setCookie(t,secure)})}
   if(p==='/dashboard/account/delete'){if(String(f.confirm||'').trim()!=='DELETE'||!pwOk(String(f.current||''),user.pass))return await flash('Type DELETE and your current password to confirm.');
    const ms=await store.listIdx('member',user.id);
    for(const m of ms.filter(m=>m.role==='owner')){if((await store.list('member',m.acct)).length>1)return await flash('You own a workspace with other people. Remove them or hand it over first.')}
    for(const m of ms){if(m.role==='owner'){for(const t of ['payment','sub','merchant','invite','customer','link','member'])for(const r of await store.list(t,m.acct))await store.del(t,r.id);await store.del('account',m.acct)}else await store.del('member',m.id)}
    await store.del('user',user.id);await store.del('email',user.email);return go('/login',{'set-cookie':'op_s=; Max-Age=0; Path=/'})}}
  if(p==='/dashboard/switch'){const a=u.searchParams.get('acct');if(accounts.some(x=>x.id===a)){await store.put('session',{...me.session,acct:a})}return back('overview')}
  if(M==='POST'){const f=parse(await readBody(q));
   if(p==='/dashboard/store'){if(!canW)return deny();if((await store.list('merchant',acct.id)).length>=20)return send(400,'Store limit reached');
    const key='sk_test_'+crypto.randomBytes(16).toString('hex'),mer={id:rid('m_',4),acct:acct.id,name:String(f.name||'Store').slice(0,60),prefix:key.slice(0,14),whsec:'whsec_'+crypto.randomBytes(16).toString('hex'),_idx:sha(key),created:Date.now()};await store.put('merchant',mer);
    if(wantJson)return json(200,{id:mer.id,name:mer.name,key,whsec:mer.whsec});return send(200,await view('connect',{reveal:{name:mer.name,key,whsec:mer.whsec}}))}
   if(p==='/dashboard/roll'){if(!can.money)return deny();if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const key='sk_test_'+crypto.randomBytes(16).toString('hex');Object.assign(mer,{prefix:key.slice(0,14),whsec:'whsec_'+crypto.randomBytes(16).toString('hex'),_idx:sha(key)});await store.put('merchant',mer);
    return send(200,await view('connect',{reveal:{name:mer.name,key,whsec:mer.whsec,rolled:true}}))}
   if(p.startsWith('/dashboard/security/')){const uu=await store.get('user',user.id),sv=async(m,e={})=>send(200,await view('security',{flash:m,...e}));
    if(p==='/dashboard/security/confirm'){if(!uu.mfa||!uu.mfa.on)return sv('Turn on two-step login first.');if(await limited('stp:'+user.id))return send(429,'Too many tries.');const n=SEC.totpOk(lib.dec(uu.mfa.secret),f.code);if(n&&n>(uu.mfa.last||0)){uu.mfa.last=n;await store.put('user',uu)}else if(!SEC.useCode(uu.mfa,f.code)){await strike('stp:'+user.id);await SEC.log(store,acct.id,user.email,'Wrong confirm code',clientIp(q));return sv('That code is not right.')}else await store.put('user',uu);await store.put('session',{...me.session,stepup:Date.now()+6e5});await SEC.log(store,acct.id,user.email,'Confirmed with code',clientIp(q));return sv('Confirmed for 10 minutes. Now do your action again.')}
    if(p==='/dashboard/security/2fa/start'){const sec=SEC.secret();uu.mfa_pending=lib.enc(sec);await store.put('user',uu);return sv('',{secx:{pending:{secret:sec,uri:SEC.uri(sec,uu.email)}}})}
    if(p==='/dashboard/security/2fa/on'){if(!uu.mfa_pending)return sv('Start again.');const sec=lib.dec(uu.mfa_pending),n=SEC.totpOk(sec,f.code);if(!n)return sv('That code is not right. Try the next one.',{secx:{pending:{secret:sec,uri:SEC.uri(sec,uu.email)}}});const c=SEC.newCodes();uu.mfa={on:true,secret:lib.enc(sec),rec:c.hashed,last:n};delete uu.mfa_pending;await store.put('user',uu);await SEC.log(store,acct.id,user.email,'Two-step login turned on',clientIp(q));return sv('Two-step login is on.',{secx:{codes:c.plain}})}
    if(p==='/dashboard/security/2fa/off'){if(!uu.mfa||!pwOk(String(f.password||''),uu.pass))return sv('Password is not right.');const n=SEC.totpOk(lib.dec(uu.mfa.secret),f.code);if(!(n&&n>(uu.mfa.last||0))&&!SEC.useCode(uu.mfa,f.code))return sv('Code is not right.');delete uu.mfa;await store.put('user',uu);await SEC.log(store,acct.id,user.email,'Two-step login turned off',clientIp(q));return sv('Two-step login is off.')}
    if(p==='/dashboard/security/signout-others'){const keep=me.session.id;for(const s of await store.list('session',null,500))if(s.uid===user.id&&s.id!==keep)await store.del('session',s.id);await SEC.log(store,acct.id,user.email,'Signed out all other devices',clientIp(q));return sv('Other devices signed out.')}}
    if(p==='/dashboard/vip'){if(!canW)return deny();const fr=await store.get('account',acct.id);fr.vip_min=Math.max(1,Math.min(1e9,parseFloat(f.vip_min)||1000));await store.put('account',fr);SEC.log(store,acct.id,user.email,'VIP level set to '+fr.vip_min,clientIp(q));return back('customers')}
   if(p.startsWith('/dashboard/payouts/')){const PY=require('./payouts'),fr=await store.get('account',acct.id),sv=async m=>send(200,await view('payouts',{flash:m}));fr.splits=fr.splits||[];
    if(p==='/dashboard/payouts/paid'){if(!can.money)return deny();const b=fr.splits.find(x=>x.id===f.bucket);if(!b||(!isOwner&&b.share!=='team'))return send(404,'Not found');const per=String(f.period||'');const all=await store.list('payment',acct.id,2000);const T=PY.totals(all,per==='all'?'all':'month');const id=rid('po_');if(!(await store.list('payout',acct.id,300)).some(x=>x.bucket===b.id&&x.period===per)){const am={};Object.keys(T).forEach(c=>am[c]=Math.round(T[c]*b.pct/100));await store.put('payout',{id,acct:acct.id,bucket:b.id,period:per,amounts:am,by:user.name||user.email,created:Date.now()})}return go('/dashboard?tab=payouts'+(f.range==='all'?'&range=all':''))}
    if(p==='/dashboard/payouts/unpaid'){if(!can.money)return deny();const x=await store.get('payout',String(f.id||''));if(x&&x.acct===acct.id)await store.del('payout',x.id);return go('/dashboard?tab=payouts')}
    if(!isOwner)return deny();
    if(p==='/dashboard/payouts/save'){SEC.log(store,acct.id,user.email,'Payout split changed',clientIp(q));const c=PY.clean(f),others=fr.splits.filter(x=>x.id!==f.id).reduce((s,x)=>s+x.pct,0);if(others+c.pct>100)return sv('That is more than 100% in total. Lower a percent first.');if(f.id&&fr.splits.some(x=>x.id===f.id))fr.splits=fr.splits.map(x=>x.id===f.id?{...x,...c}:x);else{if(fr.splits.length>=20)return sv('Up to 20 buckets.');fr.splits.push({id:rid('b_',4),...c})}await store.put('account',fr);return sv('Saved.')}
    if(p==='/dashboard/payouts/delete'){fr.splits=fr.splits.filter(x=>x.id!==f.id);await store.put('account',fr);return sv('Removed.')}}
   if(p.startsWith('/dashboard/mail/')||p.startsWith('/dashboard/customer/')){if(!can.money)return deny();
    const fr=await store.get('account',acct.id),cust=async()=>{const c=f.id?await store.get('customer',String(f.id)):null;return c&&c.acct===acct.id?c:null},mailPage=async m=>send(200,await view('emails',{flash:m})),custPage=async(c,m)=>go('/dashboard/customer?id='+encodeURIComponent(c.id)+'&m='+encodeURIComponent(m));
    if(p==='/dashboard/mail/provider'){SEC.log(store,acct.id,user.email,'Email sender changed',clientIp(q));const pv=String(f.provider||'velour');if(!emailer.PROVIDERS[pv])return mailPage('Pick an email service.');const old=emailer.cfgOf(fr),c={provider:pv};for(const [n] of emailer.PROVIDERS[pv].fields){const v=emailer.sane(f[pv+'_'+n],200);c[n]=v||((pv===old.provider)?old[n]:'')||''}
     if(pv!=='velour'&&(!c.key||!emailer.mailOk(c.from||'')))return mailPage('Add your key and a real From email.');if(pv==='velour'&&c.reply&&!emailer.mailOk(c.reply))return mailPage('Your reply email does not look right.');if(pv==='mailjet'&&!c.secret)return mailPage('Add the Mailjet secret key.');if(pv==='mailgun'&&!c.domain)return mailPage('Add your Mailgun domain.');
     fr.mailcfg=lib.enc(JSON.stringify(c));await store.put('account',fr);return mailPage('Saved. Press "Send me a test email" to check it.')}
    if(p==='/dashboard/mail/design'){const H=(v,d)=>/^#[0-9a-f]{6}$/i.test(v||'')?v:d,lg=emailer.sane(f.logo,300);fr.maildesign={color:H(f.color,'#2c4a3e'),bg:H(f.bg,'#eef1ee'),card:H(f.card,'#ffffff'),ink:H(f.ink,'#18211e'),radius:Math.min(40,Math.max(0,parseInt(f.radius)||18)),logo:/^https:\/\//.test(lg)?lg:'',footer:emailer.sane(f.footer,300),cta:emailer.sane(f.cta,24)||'Open',font:['Arial','Georgia','Courier'].includes(f.font)?f.font:'Arial'};await store.put('account',fr);return mailPage('Email look saved.')}
    if(p==='/dashboard/mail/template'){const ev=String(f.ev||'');if(!emailer.EVENTS[ev])return mailPage('Unknown email.');fr.mailtpl={...(fr.mailtpl||{}),[ev]:{on:f.on==='1'||f.on==='on',delay:Math.min(168,Math.max(0,+f.delay||0))||undefined,subject:emailer.sane(f.subject,150)||emailer.EVENTS[ev].subject,body:String(f.body||'').slice(0,4000)||emailer.EVENTS[ev].body}};await store.put('account',fr);return mailPage('Saved.')}
    if(p==='/dashboard/mail/test'){const r=await emailer.send(store,fr,{to:user.email,subject:'Test email from your Velour store',text:'If you can read this, your email setup works.\n\n'+(fr.name||'Your store'),event:'test',storeName:fr.name});return mailPage(r.ok?'Sent to '+user.email+'. Check your inbox.':r.error)}
    if(p==='/dashboard/mail/send'){const c=await cust();if(!c)return send(404,'Not found');const body=String(f.body||'').slice(0,4000),sub=emailer.sane(f.subject,150);if(!sub||!body)return custPage(c,'Add a subject and a message.');const r=await emailer.send(store,fr,{to:c.email,subject:sub,text:body,customer:c.id,event:'manual',storeName:fr.name});return custPage(c,r.ok?'Email sent.':r.error)}
    if(p==='/dashboard/customer/note'){const c=await cust();if(!c)return send(404,'Not found');const t=emailer.sane(f.text,500);if(t){c.notes=[...(c.notes||[]),{at:Date.now(),by:user.name||user.email,text:t}].slice(-100);await store.put('customer',c)}return custPage(c,'Note saved.')}
    if(p==='/dashboard/customer/charge'){const c=await cust();if(!c)return send(404,'Not found');const cur=String(f.currency||'').toUpperCase(),what=emailer.sane(f.what,120),amt=parseFloat(String(f.amount||'').replace(',','.'));const mer=(await store.list('merchant',acct.id))[0];if(!mer)return custPage(c,'Add a store first.');if(!lib.CURRENCIES.includes(cur)||!(amt>0))return custPage(c,'Check the amount and currency.');
     const r=await makeSession(mer,{amount:lib.toMinor(String(amt),cur),currency:cur,email:c.email,description:what,order_id:what},BASE,{noTax:true,extra:{name:c.name||undefined}});if(r.code!==200)return custPage(c,r.body.error||'Could not make the link.');
     const m=await emailer.send(store,fr,{to:c.email,subject:emailer.fill(emailer.tplOf(fr,'payment.request').subject,{store:fr.name}),text:emailer.fill(emailer.tplOf(fr,'payment.request').body,{name:c.name||c.email.split('@')[0],amount:cur+' '+amt.toFixed(2),store:fr.name,link:r.body.url}),customer:c.id,event:'payment.request',storeName:fr.name});return custPage(c,m.ok?'Pay link emailed: '+r.body.url:'Link made but the email failed: '+r.body.url+' ('+m.error+')')}
   }
   if(p==='/dashboard/refund'){SEC.log(store,acct.id,user.email,'Refund requested',clientIp(q));if(!can.money)return deny();const x=await store.get('payment',f.id);if(!x||x.acct!==acct.id)return send(404,'Not found');if(x.status==='paid'&&!(await store.once('refundlock',x.id))){return cback(f,'payments')}if(x.status==='paid'){try{await doRefund(x)}catch(e){return send(502,await view('payments',{flash:e.message}))}}return cback(f,'payments')}
   if(p==='/dashboard/payment/paid'){if(!can.money)return deny();const x=await store.get('payment',f.id);if(!x||x.acct!==acct.id||x.bank!=='manual'&&x.bank!=='hosted')return send(404,'Not found');if(x.status==='pending'){x.status='paid';x.ref='manual';await store.put('payment',x);await recordCustomer(x);await hook(x,'payment.paid',{tax:x.tax,subtotal:x.subtotal,currency:x.currency})}return back('payments')}
   if(p==='/dashboard/cancel'){if(!can.money)return deny();const sb=await store.get('sub',f.id);if(!sb||sb.acct!==acct.id)return send(404,'Not found');await doCancel(sb,'merchant');return cback(f,'subscriptions')}
   if(p==='/dashboard/invite'){if(!can.team)return deny();SEC.log(store,acct.id,user.email,'Team invite sent',clientIp(q));const email=String(f.email||'').trim().toLowerCase();if(!emailOk(email))return send(400,await view('team',{flash:'Enter a valid email address.'}));
    const rl=can.grant.includes(f.role)?f.role:'',tok=crypto.randomBytes(20).toString('hex');if(!rl)return deny();await store.put('invite',{id:tok,acct:acct.id,email,role:rl,exp:Date.now()+6048e5,created:Date.now()});
    const em=await mail.send({to:email,subject:`You are invited to ${acct.name} on Velour`,text:`${user.name||user.email} invited you to ${acct.name} on Velour as ${rl}. Join here (valid 7 days): ${BASE}/signup?invite=${tok}`,html:mail.wrap('You are invited',`<p>${mail.esc(user.name||user.email)} invited you to <b>${mail.esc(acct.name)}</b> as ${rl}.</p><p>The link works for 7 days.</p>`,{url:BASE+'/signup?invite='+tok,label:'Join the team'})});
    return send(200,await view('team',{flash:`${em.ok?'Invite emailed to '+email+'. You can also share this link':'Invite ready for '+email+'. Send them this link'} (valid 7 days): ${BASE}/signup?invite=${tok}`,inviteLink:`${BASE}/signup?invite=${tok}`}))}
    if(false){return send(200,await view('team',{flash:`Invite ready for ${email}. Send them this link (valid 7 days): ${BASE}/signup?invite=${tok}`,inviteLink:`${BASE}/signup?invite=${tok}`}))}
   if(p==='/dashboard/invite/revoke'){if(!can.team)return deny();const i=await store.get('invite',f.id);if(i&&i.acct===acct.id)await store.del('invite',i.id);return back('team')}
   if(p==='/dashboard/member/role'){if(!isOwner)return deny();const mm=await store.get('member',acct.id+':'+f.uid);if(!mm||mm.role==='owner'||!RL.INVITABLE.includes(f.role))return send(400,'Not allowed');mm.role=f.role;await store.put('member',mm);return back('team')}
   if(p==='/dashboard/member/remove'){if(!isOwner)return deny();const mm=await store.get('member',acct.id+':'+f.uid);if(!mm||mm.role==='owner')return send(400,'Owners cannot be removed.');await store.del('member',mm.id);return back('team')}
   if(p==='/dashboard/store/settings'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const cc=v=>String(v||'').trim().toUpperCase(),amt=v=>{const n=parseFloat(v);return n>0?n:0};
    mer.tax={mode:['exclusive','inclusive'].includes(f.tax_mode)?f.tax_mode:'off',home:/^[A-Z]{2}$/.test(cc(f.tax_home))?cc(f.tax_home):'',rates:lib.parseRates(f.tax_rates)};
    mer.risk={max_amount:0,review_over:0,blocked:String(f.blocked||'').toUpperCase().split(/[\s,]+/).filter(c=>/^[A-Z]{2}$/.test(c)),velocity:Math.min(100,Math.max(1,parseInt(f.velocity)||6))};
    mer.risk.max_amount=amt(f.max_amount);mer.risk.review_over=amt(f.review_over); // major units; converted per currency when checked
    await store.put('merchant',mer);return send(200,await view('connect',{flash:'Saved settings for '+mer.name+'.'}))}
   if(p==='/dashboard/link'){if(!canW)return deny();const mer=await store.get('merchant',f.merchant);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const cur=String(f.currency||'AUD').toUpperCase();if(!lib.CURRENCIES.includes(cur))return send(400,'Bad currency');const amt=lib.toMinor(f.amount,cur);if(!(amt>=1))return send(400,'Bad amount');
    await store.put('link',{id:rid('',6).replace(/^_/,'')||crypto.randomBytes(5).toString('hex'),acct:acct.id,merchant:mer.id,name:String(f.name||'Payment').slice(0,80),amount:amt,currency:cur,interval:INTERVALS[f.interval]?f.interval:undefined,escrow_days:(String(f.interval||'').match(/^escrow(\d+)$/)||[])[1]?+String(f.interval).replace('escrow',''):undefined,active:true,created:Date.now()});return back('links')}
   if(p==='/dashboard/link/toggle'){if(!canW)return deny();const l=await store.get('link',f.id);if(!l||l.acct!==acct.id)return send(404,'Not found');l.active=!l.active;await store.put('link',l);return back('links')}
   if(p==='/dashboard/bank/connect'){SEC.log(store,acct.id,user.email,'Gateway connect attempted',clientIp(q));if(!isOwner)return deny();const ad=adapters.get(f.bank);if(!ad)return send(400,await view('bank',{flash:'Pick a bank from the list.'}));
    const t=k=>String(f[k]==null?'':f[k]).trim().slice(0,2000),cfg={key:t('key'),whsec:t('whsec')};
    if(ad.name==='custom')cfg.c={label:t('label').slice(0,60)||'My bank',checkout_url:t('checkout_url'),auth_header:t('auth_header')||'Authorization',auth_prefix:f.auth_prefix==null?'Bearer ':String(f.auth_prefix),body:t('body')||undefined,url_path:t('url_path'),id_path:t('id_path'),sig_header:t('sig_header')||'x-signature',event_path:t('event_path'),paid:t('paid'),failed:t('failed'),refunded:t('refunded'),pay_id_path:t('pay_id_path'),ref_path:t('ref_path'),event_id_path:t('event_id_path'),refund_url:t('refund_url'),refund_body:t('refund_body')||undefined,mode:f.mode==='live'?'live':'test'};
    if(ad.name==='manual')cfg.c={instructions:t('instructions')};
    if(ad.name==='hosted')cfg.c={url:t('url')};
    if(ad.name==='paypal')cfg.c={client:t('client').replace(/[^\w.-]/g,'').slice(0,200),mode:f.mode==='test'?'test':'live'};
    if(ad.name==='tagada')cfg.c={storeId:t('store_id'),gmid:t('gmid').replace(/[^\w.-]/g,'').slice(0,40)||undefined,country:(t('country').toUpperCase().match(/^[A-Z]{2}$/)||['US'])[0],mode:f.mode==='test'?'test':'live'};
    if(ad.name==='nmi')cfg.c={own:(()=>{const pem=k=>String(f[k]||'').trim().slice(0,12000),o={appleMid:t('apple_mid').slice(0,120)||undefined,appleName:t('apple_name').slice(0,60)||undefined,appleCert:pem('apple_cert')||undefined,appleKey:pem('apple_key')||undefined,gmid:t('g_mid').replace(/[^\w.-]/g,'').slice(0,40)||undefined,gwid:t('g_terminal').replace(/[^\w.-]/g,'').slice(0,40)||undefined};return Object.values(o).some(Boolean)?o:undefined})(),tokkey:t('tokkey').replace(/[^\w-]/g,'').slice(0,80)||undefined,gid:t('gid').replace(/[^\w-]/g,'').slice(0,40)||undefined,country:(t('country').toUpperCase().match(/^[A-Z]{2}$/)||['US'])[0],host:t('host').replace(/^https?:\/\//,'').replace(/\/.*$/,'')||undefined,mode:f.mode==='test'?'test':'live'};
    const a0=await store.get('account',acct.id),L0=banksOf(a0);if(L0.length>=20)return send(400,await view('bank',{flash:'You can connect up to 20 gateways (MIDs).'}));
    const newId=L0.length===0||!L0.some(z=>z.id==='main')&&!a0.banks?'main':'b_'+crypto.randomBytes(3).toString('hex');
    let r;try{r=await ad.connect(cfg,`${BASE}/bank/webhook/${acct.id}${newId==='main'?'':'/'+newId}`)}catch(e){return send(400,await view('bank',{flash:e.message}))}
    const a=await store.get('account',acct.id),label=ad.name==='custom'?cfg.c.label:(t('label').slice(0,60)||ad.label);const nb={id:newId,name:ad.name,label,cfg:lib.enc(JSON.stringify({key:cfg.key,whsec:r.whsec,c:cfg.c})),mode:r.mode,since:Date.now(),on:true};a.banks=[...banksOf(a),nb];delete a.bank;await store.put('account',a);
    if(wantJson)return json(200,{ok:true,acct:acct.id,mode:r.mode});return send(200,await view('bank',{flash:`${label} connected${r.mode==='live'?'':' (practice keys)'}. ${banksOf(a).length>1?'It is added to your list; set the order below.':'New checkouts now use it.'}`}))}
   if(p==='/dashboard/shopify/connect'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const shop=shopify.cleanShop(f.shop),tok=String(f.token||'').trim(),sec=String(f.secret||'').trim(),cid=String(f.client_id||'').trim(),csec=String(f.client_secret||'').trim(),method=String(f.method||'').trim().slice(0,80)||'Velour';
    const fail=async m=>send(400,await view('connect',{flash:m}));
    if(!shopify.shopOk(shop))return fail('Shop address must look like yourstore.myshopify.com');if(!(cid&&csec)&&!(tok&&sec))return fail('Paste the Client ID and Client secret from your Shopify app.');
    const sv=cid&&csec?{cid,csec}:{token:tok,secret:sec};let c={shop,token:tok},name;try{if(sv.cid){const t=await shopify.clientToken(shop,cid,csec);Object.assign(sv,t);c.token=t.token}name=await shopify.check(c)}catch(e){return fail(e.message)}
    try{await shopify.register(c,`${BASE}/shopify/hook/${mer.id}`)}catch(e){return fail(e.message)}
    mer.shopify={shop,name,method,cfg:lib.enc(JSON.stringify(sv)),since:Date.now()};await store.put('merchant',mer);
    return send(200,await view('connect',{flash:`Shopify connected: ${name}. Last step: put the instructions below into your manual payment method.`}))}
   if(p==='/dashboard/shopify/oauth'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const shop=shopify.cleanShop(/\./.test(String(f.shop||''))?f.shop:String(f.shop||'').trim()+'.myshopify.com');if(!E.SHOPIFY_CLIENT_ID)return send(400,await view('connect',{flash:'One-click connect is not switched on yet. Use the Client ID option below.'}));
    if(!shopify.shopOk(shop))return send(400,await view('connect',{flash:'Type your store name, like yourstore'}));
    const sid=rid('ss_');await store.put('shopstate',{id:sid,acct:acct.id,merchant:mer.id,shop,exp:Date.now()+6e5});return go(shopify.authUrl(shop,E.SHOPIFY_CLIENT_ID,`${BASE}/shopify/callback`,sid))}
   if(p==='/dashboard/setup'){const a=await store.get('account',acct.id);a.setup=a.setup||{};const d=String(f.do||'');if(d==='skip'&&/^\w+$/.test(String(f.step||''))){a.setup.skipped=[...new Set([...(a.setup.skipped||[]),f.step])]}else if(d==='hide')a.setup.hidden=true;else if(d==='reset')a.setup={seen:true};else return send(400,'Not allowed');await store.put('account',a);return back(d==='reset'?'overview':(f.ret||'overview'))}
   if(p==='/dashboard/escrow'){if(!can.money)return deny();const x=await store.get('payment',f.id);if(!x||x.acct!==acct.id||!x.escrow)return send(404,'Not found');escrow.sync(x);
    if(f.do==='release'){if(!escrow.release(x,'seller'))return send(400,await view('payments',{flash:'This cannot be released now.'}));await store.put('payment',x);await hook(x,'payment.escrow.released');return back('payments')}
    if(f.do==='refund'&&x.status==='paid'){await doRefund(x);escrow.sync(x);await store.put('payment',x);return back('payments')}return send(400,'Not allowed')}
   if(p==='/dashboard/host/connect'){if(!can.build)return deny();const pv=String(f.provider||''),tok=String(f.token||'').trim();if(!hosts.PROVIDERS[pv]||tok.length<8)return send(400,await view('hub',{flash:'Paste the token from your account.'}));
    let r;try{r=await hosts.check(pv,tok)}catch(e){return send(400,await view('hub',{flash:e.message}))}
    const a=await store.get('account',acct.id);a.hosts=(a.hosts||[]).filter(h=>h.provider!==pv);a.hosts.push({id:rid('h_'),provider:pv,who:r.who,token:lib.enc(tok),since:Date.now()});await store.put('account',a);return send(200,await view('hub',{flash:`${hosts.PROVIDERS[pv].label} connected as ${r.who}.`,hostPick:pv}))}
   if(p==='/dashboard/host/disconnect'){if(!can.build)return deny();const a=await store.get('account',acct.id);a.hosts=(a.hosts||[]).filter(h=>h.id!==f.id);await store.put('account',a);return back('hub')}
   if(p==='/dashboard/host/install'){if(!can.build)return deny();const a=await store.get('account',acct.id),h=(a.hosts||[]).find(z=>z.id===f.id),mer=await store.get('merchant',f.merchant);if(!h||!mer||mer.acct!==acct.id)return send(404,'Not found');
    const key='sk_test_'+crypto.randomBytes(16).toString('hex');let msg;try{msg=await hosts.install(h.provider,lib.dec(h.token),String(f.project||'').slice(0,200),{key,base:BASE})}catch(e){return send(400,await view('hub',{flash:e.message,hostPick:h.provider}))}
    Object.assign(mer,{prefix:key.slice(0,14),_idx:sha(key)});await store.put('merchant',mer);return send(200,await view('hub',{flash:msg+' (Store "'+mer.name+'" got a fresh private key; the old one stopped working.)',hostPick:h.provider}))}
   if(p==='/dashboard/access/new'){if(!can.team)return deny();const mine2=(await store.list('pinv',acct.id)).filter(r=>!r.used);if(mine2.length>=5)return send(400,await view('account',{flash:'You have 5 unused codes. Share one first.'}));await store.put('pinv',{id:crypto.randomBytes(6).toString('hex').toUpperCase(),acct:acct.id,by:user.id,created:Date.now()});return back('account')}
   if(p==='/dashboard/access/del'){if(!can.team)return deny();const r=await store.get('pinv',String(f.id||''));if(r&&r.acct===acct.id&&!r.used)await store.del('pinv',r.id);return back('account')}
   if(p==='/dashboard/ai/connect'){if(!canW)return deny();const pv=String(f.provider||''),key=String(f.key||'').trim();if(!ai.PROVIDERS[pv]||key.length<8)return send(400,await view('studio',{flash:'Paste the key from your AI account.'}));
    let r;try{r=await ai.check(pv,key)}catch(e){return send(400,await view('studio',{flash:e.message}))}
    const a=await store.get('account',acct.id);a.ai=(a.ai||[]).filter(c=>c.provider!==pv);a.ai.push({id:rid('ai_'),provider:pv,label:ai.PROVIDERS[pv].label,model:r.model,key:lib.enc(key),since:Date.now()});await store.put('account',a);
    return send(200,await view('studio',{flash:`${ai.PROVIDERS[pv].label} connected. It will use ${r.model}.`}))}
   if(p==='/dashboard/ai/disconnect'){if(!canW)return deny();const a=await store.get('account',acct.id);a.ai=(a.ai||[]).filter(c=>c.id!==f.id);await store.put('account',a);return back('studio')}
   if(p==='/dashboard/ai/generate'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');const a=await store.get('account',acct.id),c=(a.ai||[]).find(z=>z.id===f.ai);if(!c)return send(400,await view('studio',{flash:'Choose a connected AI.'}));
    const key='ai:'+acct.id;if(await limited(key))return send(429,await view('studio',{flash:'Too many tries. Wait a few minutes.'}));await strike(key);
    const brief=String(f.brief||'').trim().slice(0,800);let res;try{res={mid:mer.id,r:await ai.design(c.provider,lib.dec(c.key),c.model,brief)}}catch(e){res={mid:mer.id,error:e.message}}
    return send(200,await view('studio',{aiResult:res,aiBrief:brief}))}
   if(p==='/dashboard/ai/apply'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');let r;try{r=ai.parse(f.json)}catch{return back('studio')}
    mer.brand=require('./theme').clean({color:r.color||(mer.brand&&mer.brand.color)||'',message:r.message,button:r.button,font:r.font,shape:r.shape,bg:r.bg,cardbg:r.cardbg,ink:r.ink,btntext:r.btntext},mer.brand||{});mer.funnel={headline:r.headline,bullets:r.bullets,upsell:r.upsell,thanks:r.thanks};await store.put('merchant',mer);return send(200,await view('studio',{flash:`Saved. ${mer.name} checkout now uses this look.`}))}
   if(p==='/dashboard/store/copy'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');let r;try{r=await require('./storecopy').copy(f.url)}catch(e){return send(200,await view('studio',{flash:'Could not copy that store: '+e.message}))}
    mer.brand=require('./theme').clean({color:r.color,logo:r.logo,message:r.message,...(r.font?{font:r.font}:{})},mer.brand||{});for(const k of ['color','logo','message'])if(!r[k])mer.brand[k]=(await store.get('merchant',mer.id)).brand?.[k]||'';await store.put('merchant',mer);return send(200,await view('studio',{flash:'Copied from your store: '+[r.name&&'name '+r.name,r.logo&&'logo',r.color&&'colour '+r.color,r.message&&'welcome words'].filter(Boolean).join(', ')+'. Open a payment link to see your branded checkout.'}))}
   if(p==='/dashboard/store/theme'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');mer.brand=require('./theme').clean(f,mer.brand||{});await store.put('merchant',mer);return send(200,await view('studio',{flash:'Saved. Your checkout now looks like this. Open a pay link to see it.',pick:mer.id}))}
   if(p==='/dashboard/store/theme/reset'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');mer.brand={return_url:(mer.brand||{}).return_url||''};await store.put('merchant',mer);return send(200,await view('studio',{flash:'Checkout look reset.'}))}
   if(p==='/dashboard/store/brand'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');
    const t=(v,n)=>String(v||'').trim().slice(0,n);mer.brand={color:/^#[0-9a-f]{6}$/i.test(t(f.color,7))?t(f.color,7):'',logo:cleanUrl(t(f.logo,300))||'',message:t(f.message,160),button:t(f.button,24),return_url:cleanUrl(t(f.return_url,300))||''};await store.put('merchant',mer);return back('connect')}
   if(p==='/dashboard/shopify/disconnect'){if(!canW)return deny();const mer=await store.get('merchant',f.id);if(!mer||mer.acct!==acct.id)return send(404,'Not found');delete mer.shopify;await store.put('merchant',mer);return back('connect')}
   if(p.startsWith('/dashboard/bank/')||p.startsWith('/dashboard/routing/')||p.startsWith('/dashboard/wallet/')){if(!isOwner)return deny();const a=await store.get('account',acct.id);a.banks=banksOf(a);delete a.bank;const L=a.banks,i=L.findIndex(z=>z.id===f.id);
    if(p==='/dashboard/wallet/applefile'){const host=new URL(BASE).host.toLowerCase(),txt=String(f.content||'').trim().slice(0,20000),cur=await store.get('applefile',host);
     if(cur&&cur.acct!==acct.id)return send(400,await view('bank',{flash:'This address already serves another account\'s Apple Pay file. Ask for your own address, like yourshop.'+host+'.'}));
     if(!txt){if(cur)await store.del('applefile',host);return back('bank')}
     await store.put('applefile',{id:host,acct:acct.id,content:txt});return send(200,await view('bank',{flash:'Apple Pay file saved at '+BASE+'/.well-known/apple-developer-merchantid-domain-association'}))}
    if(p==='/dashboard/bank/disconnect'){if(i<0)return send(404,'Not found');L.splice(i,1);a.routing=(a.routing||[]).map(r=>({...r,chain:r.chain.filter(z=>z!==f.id)})).filter(r=>r.chain.length);await store.put('account',a);return back('bank')}
    if(p==='/dashboard/bank/toggle'){if(i<0)return send(404,'Not found');L[i].on=L[i].on===false;await store.put('account',a);return back('bank')}
    if(p==='/dashboard/bank/weight'){if(i<0)return send(404,'Not found');L[i].w=Math.max(0,Math.min(100,Math.round(+f.w)||0));await store.put('account',a);return back('bank')}
    if(p==='/dashboard/bank/move'){if(i<0)return send(404,'Not found');const k=f.dir==='up'?i-1:i+1;if(k>=0&&k<L.length)[L[i],L[k]]=[L[k],L[i]];await store.put('account',a);return back('bank')}
    if(p==='/dashboard/routing/add'){const from=Math.max(0,+f.from||0),to=Math.max(0,+f.to||0),cur=String(f.cur||'ANY').toUpperCase(),chain=[f.c1,f.c2,f.c3].filter((z,n,ar)=>z&&L.some(b=>b.id===z)&&ar.indexOf(z)===n);
     if(cur!=='ANY'&&!lib.CURRENCIES.includes(cur))return send(400,await view('bank',{flash:'Unknown currency.'}));if(to&&to<=from)return send(400,await view('bank',{flash:'"Up to" must be bigger than "From".'}));if(!chain.length)return send(400,await view('bank',{flash:'Pick at least one gateway for the rule.'}));
     a.routing=[...(a.routing||[]),{id:rid('r_'),cur,from,to,chain}].slice(0,20);await store.put('account',a);return back('bank')}
    if(p==='/dashboard/routing/delete'){a.routing=(a.routing||[]).filter(r=>r.id!==f.id);await store.put('account',a);return back('bank')}}
   return send(404,'Not found')}
  if(p==='/dashboard/customer'){const id=u.searchParams.get('id')||'';if(!id.startsWith(acct.id+':'))return send(404,'Not found');const c=await store.get('customer',id);if(!c||c.acct!==acct.id)return send(404,'Not found');
   const ps=(await store.list('payment',acct.id)).filter(x=>x.email===c.email),ss=(await store.list('sub',acct.id)).filter(x=>x.email===c.email),ms=(await store.list('msg',acct.id,200)).filter(x=>x.cid===c.id),fr=await store.get('account',acct.id);return send(200,await view('customers',{flash:String(u.searchParams.get('m')||'').slice(0,300),customer:{c,payments:ps,subs:ss,msgs:ms,hasMail:emailer.cfgOf(fr).provider!=='velour'}}))}
  if(p==='/dashboard/export'){const t=u.searchParams.get('type'),iso=x=>new Date(x).toISOString();let rows;
   if(t==='payments')rows=[['id','date','order','email','currency','subtotal','tax','total','status']].concat((await store.list('payment',acct.id)).map(x=>[x.id,iso(x.created),x.order,x.email,x.currency,lib.fromMinor(x.subtotal==null?x.amount:x.subtotal,x.currency),lib.fromMinor(x.tax||0,x.currency),lib.fromMinor(x.amount,x.currency),x.status]));
   else if(t==='customers')rows=[['email','name','country','orders','spent']].concat((await store.list('customer',acct.id)).map(c=>[c.email,c.name,c.country,c.orders,Object.entries(c.spent).map(([k,v])=>k+' '+lib.fromMinor(v,k)).join('; ')]));
   else if(t==='subscriptions')rows=[['id','order','currency','amount','interval','status','next']].concat((await store.list('sub',acct.id)).map(x=>[x.id,x.order,x.currency,lib.fromMinor(x.amount,x.currency),x.interval,x.status,x.next?iso(x.next):'']));
   else return send(404,'Not found');
   s.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="velour-${t}.csv"`,'cache-control':'no-store'});return s.end(lib.csv(rows))}
  const tab=['overview','hub','studio','payments','customers','subscriptions','links','connect','bank','team','guide','account','emails','payouts','security'].includes(u.searchParams.get('tab'))?u.searchParams.get('tab'):'overview';
  if(tab==='overview'&&can.build&&!(acct.setup&&acct.setup.seen)&&!(await store.list('merchant',acct.id)).length){const a=await store.get('account',acct.id);a.setup={...(a.setup||{}),seen:true};await store.put('account',a);return go('/dashboard?tab=connect')}
  return send(200,await view(tab,{range:+u.searchParams.get('range')||30,data:u.searchParams.get('data')||'',store:u.searchParams.get('store')||''}))}
 send(404,ui.home())
 }catch(e){console.error(e);if(!s.headersSent)s.writeHead(500,{'content-type':'application/json'});s.end(JSON.stringify({error:'Something went wrong'}))}
}
module.exports={handler,billDue,retryOutbox};
