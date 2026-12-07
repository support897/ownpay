// Stripe as one bank. Each Velour account saves its OWN Stripe key (encrypted); nothing is shared between accounts.
// Stripe's hosted page takes the card, so card numbers never reach Velour. Apple Pay, Google Pay and Link show there by themselves.
const crypto=require('crypto');
const BASE=()=>process.env.STRIPE_BASE||'https://api.stripe.com';
function form(o,pre,out=new URLSearchParams()){for(const[k,v]of Object.entries(o)){if(v==null)continue;const n=pre?`${pre}[${k}]`:k;typeof v==='object'?form(v,n,out):out.append(n,String(v))}return out}
async function call(cfg,method,path,data){const r=await fetch(BASE()+path,{method,headers:{authorization:'Bearer '+cfg.key,'content-type':'application/x-www-form-urlencoded'},body:method==='GET'||!data?undefined:form(data).toString(),signal:AbortSignal.timeout(20000)});
 const j=await r.json();if(!r.ok)throw new Error('Stripe says: '+(j.error&&j.error.message||r.status));return j}
const join=(u,q)=>u+(u.includes('?')?'&':'?')+q;
const EVENTS=['checkout.session.completed','checkout.session.expired','invoice.paid','invoice.payment_failed','customer.subscription.deleted','charge.refunded'];
// One click: check the key works, then make the webhook for the user and keep its signing secret.
async function connect(cfg,webhookUrl){if(!/^(sk|rk)_(test|live)_/.test(cfg.key||''))throw new Error('That does not look like a Stripe secret key. It starts with sk_test_ or sk_live_.');
 const bal=await call(cfg,'GET','/v1/balance');
 const w=await call(cfg,'POST','/v1/webhook_endpoints',{url:webhookUrl,enabled_events:Object.fromEntries(EVENTS.map((e,i)=>[i,e])),description:'Velour'});
 return {whsec:w.secret,mode:bal.livemode?'live':'test',hook:w.id}}
async function checkout(cfg,x,merchantName,site){
 const sub=x.mode==='subscription',li={price_data:{currency:x.currency.toLowerCase(),unit_amount:x.amount,product_data:{name:x.description||(x.order?`${merchantName} order ${x.order}`:merchantName)}},quantity:1};
 if(sub)li.price_data.recurring={interval:x.interval||'month'};
 const meta={pay_id:x.id};
 const d={mode:sub?'subscription':'payment',line_items:{0:li},client_reference_id:x.id,metadata:meta,customer_email:x.email,
  success_url:x.return_url?join(x.return_url,`pay_id=${x.id}&status=paid`):`${site}/pay/${x.id}`,
  cancel_url:x.return_url?join(x.return_url,`pay_id=${x.id}&status=canceled`):`${site}/pay/${x.id}`};
 d[sub?'subscription_data':'payment_intent_data']={metadata:meta};
 const s=await call(cfg,'POST','/v1/checkout/sessions',d);return {id:s.id,url:s.url}}
const refund=(cfg,pi)=>call(cfg,'POST','/v1/refunds',{payment_intent:pi});
const cancelSub=(cfg,id)=>call(cfg,'DELETE','/v1/subscriptions/'+id);
function verify(raw,header,secret,now=Date.now()){if(!secret||!header)return false;
 const p=Object.fromEntries(header.split(',').map(s=>s.split('=')));const t=+p.t;if(!t||Math.abs(now/1000-t)>300)return false;
 const want=crypto.createHmac('sha256',secret).update(`${p.t}.${raw}`).digest('hex');
 return header.split(',').filter(s=>s.startsWith('v1=')).some(s=>{const a=Buffer.from(s.slice(3)),b=Buffer.from(want);return a.length===b.length&&crypto.timingSafeEqual(a,b)})}
function normalize(cfg,raw,headers){
 if(!verify(raw,headers['stripe-signature'],cfg.whsec))return {bad:true};
 const ev=JSON.parse(raw),o=ev.data.object,e={id:ev.id};
 switch(ev.type){
  case 'checkout.session.completed':if(o.payment_status!=='paid'&&o.payment_status!=='no_payment_required')return e;
   return {...e,type:'paid',pay_id:o.client_reference_id||(o.metadata||{}).pay_id,ref:o.payment_intent||o.subscription,pi:o.payment_intent,sub:o.mode==='subscription'?o.subscription:undefined,name:(o.customer_details||{}).name,country:((o.customer_details||{}).address||{}).country};
  case 'checkout.session.expired':case 'checkout.session.async_payment_failed':return {...e,type:'failed',pay_id:o.client_reference_id};
  case 'invoice.paid':return o.billing_reason==='subscription_cycle'?{...e,type:'renewed',sub:o.subscription,amount:o.amount_paid}:e;
  case 'invoice.payment_failed':return {...e,type:'renewal_failed',sub:o.subscription,amount:o.amount_due};
  case 'customer.subscription.deleted':return {...e,type:'canceled',sub:o.id,reason:o.cancellation_details&&o.cancellation_details.reason};
  case 'charge.refunded':return {...e,type:'refunded',pi:o.payment_intent};
 } return e}
module.exports={name:'stripe',label:'Stripe',connect,checkout,refund,cancelSub,normalize,verify};
