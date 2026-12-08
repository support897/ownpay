// TagadaPay through its Commerce API (V2). The card is tokenized in the customer's browser (TagadaPay's own vault),
// Velour's server turns the token into a saved card, then charges it. Saved cards are reused for subscription renewals.
// Built from TagadaPay's public docs and example repo. Tested against a stand-in; confirm with your real TagadaPay account.
const {hostOk}=require('./custom');
const base=cfg=>process.env.TAGADA_BASE||`https://${(cfg.c&&cfg.c.host)||'api.tagada.io'}`;
async function api(cfg,method,path,body){const r=await fetch(base(cfg)+'/api/public/v1'+path,{method,headers:{authorization:'Bearer '+cfg.key,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(25000),redirect:'error'});
 const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={raw:t.slice(0,200)}}return {ok:r.ok,status:r.status,j}}
const err=r=>{const j=r.j||{};return String(j.message||j.error||(j.error&&j.error.message)||j.raw||('HTTP '+r.status)).slice(0,200)};
async function connect(cfg){const c=cfg.c||{};if(!cfg.key)throw new Error('Paste your TagadaPay API key.');if(!c.storeId)throw new Error('Paste your TagadaPay store ID.');if(c.host&&!hostOk('https://'+c.host))throw new Error('Address must be a public name like api.tagada.io.');
 const r=await api(cfg,'GET','/auth/test');if(!r.ok)throw new Error('TagadaPay refused that API key ('+err(r)+').');return {whsec:'',mode:c.mode==='test'?'test':'live'}}
// the customer enters the card on Velour's page, which tokenizes it in the browser (nothing sensitive reaches Velour)
async function checkout(cfg,x){return {id:x.id,tagada:true}}
const done=p=>p&&p.status==='succeeded'&&(!p.requireAction||p.requireAction==='none');
const bad=p=>p&&['declined','failed','cancelled','canceled'].includes(p.status);
function read(j){const p=j&&j.payment?j.payment:j;return p&&p.id?p:null}
// token -> saved card -> charge. Returns {paid|failed|action|pending, ...}
async function charge(cfg,x,tagadaToken,returnUrl){
 const parts=(x.name||'').trim().split(/\s+/),first=parts[0]||undefined,last=parts.slice(1).join(' ')||undefined;
 const pi=await api(cfg,'POST','/payment-instruments/create-from-token',{tagadaToken,storeId:cfg.c.storeId,customerData:{email:x.email||'customer@example.com',firstName:first,lastName:last,currency:x.currency}});
 if(!pi.ok||!pi.j.paymentInstrument)return {state:'failed',text:'Card could not be saved: '+err(pi)};
 const inst=pi.j.paymentInstrument.id,cust=(pi.j.customer&&pi.j.customer.id)||pi.j.paymentInstrument.customerId;
 const pr=await api(cfg,'POST','/payments/process',{amount:x.amount,currency:x.currency,storeId:cfg.c.storeId,paymentInstrumentId:inst,customerId:cust,orderId:x.id,returnUrl});
 const p=pr.ok&&read(pr.j);if(!p)return {state:'failed',text:'TagadaPay: '+err(pr)};
 const out={ref:p.id,vault:inst,customer:cust,last4:pi.j.paymentInstrument.card&&pi.j.paymentInstrument.card.last4};
 if(done(p))return {state:'paid',...out};if(bad(p))return {state:'failed',text:p.subStatus||p.status,...out};
 const ra=p.requireAction&&p.requireAction!=='none'?p.requireAction:null;
 if(ra){const m=(p.requireActionData&&p.requireActionData.metadata)||{},acs=(m.redirect&&m.redirect.redirectUrl)||(m.threedsSession&&m.threedsSession.acsChallengeUrl)||m.acsChallengeUrl;
  if(acs)return {state:'action',url:acs+(acs.includes('?')?'&':'?')+'returnUrl='+encodeURIComponent(returnUrl+'?paymentId='+p.id),...out};
  return {state:'failed',text:'Unsupported extra step: '+ra,...out}}
 return {state:'pending',...out}}
// ask TagadaPay what happened to a payment (after 3DS, or if it was still processing)
async function poll(cfg,paymentId){const r=await api(cfg,'GET','/payments/'+encodeURIComponent(paymentId));const p=r.ok&&read(r.j);if(!p)return {state:'pending'};
 return done(p)?{state:'paid',ref:p.id}:bad(p)?{state:'failed',text:p.subStatus||p.status}:{state:'pending'}}
async function refund(cfg,ref){const r=await api(cfg,'POST','/payments/refund',{paymentIds:[ref]});if(!r.ok)throw new Error('TagadaPay refund failed: '+err(r))}
// repeat charge on a saved card (renewals), started by the merchant
async function chargeVault(cfg,vaultId,amount,currency,orderid,v={}){const r=await api(cfg,'POST','/payments/process',{amount,currency,storeId:cfg.c.storeId,paymentInstrumentId:vaultId,customerId:v.customer,orderId:orderid,initiatedBy:'merchant',reasonType:'recurring'});
 const p=r.ok&&read(r.j);return {ok:!!done(p),ref:p&&p.id,text:p?p.subStatus||p.status:err(r)}}
// which wallets the store has switched on (asked of TagadaPay with the secret key, never from the browser)
const W=require('../tagada-server');
async function wallets(cfg,host){const r=await api(cfg,'GET','/stores/'+encodeURIComponent(cfg.c.storeId)+'/payment-setup');if(!r.ok||!r.j||!r.j.config)return {apple:null,google:null};
 const conf=r.j.config,reg=W.findApplePayRegistration(conf,host);
 return {apple:W.hasNativeApplePay(conf)?{reg:reg&&reg.merchantRegistrationId||null,name:reg&&reg.displayName||undefined}:null,google:W.hasNativeGooglePay(conf)&&cfg.c.gmid?{gmid:cfg.c.gmid}:null}}
module.exports={name:'tagada',label:'TagadaPay',connect,checkout,charge,poll,wallets,refund,chargeVault,cancelSub:async()=>{},normalize:()=>({bad:true}),vaultCapable:true};
