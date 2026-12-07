// Stripe as the bank pipe. Stripe's own hosted page takes the card, so card numbers never reach this server.
// Apple Pay, Google Pay, Link and local wallets show up on that page by themselves.
// Env: STRIPE_KEY (sk_test_... or sk_live_...), STRIPE_WHSEC (whsec_... from the webhook endpoint), STRIPE_BASE (tests only)
const crypto=require('crypto');
const E=process.env, BASE=()=>E.STRIPE_BASE||'https://api.stripe.com';
const on=()=>!!E.STRIPE_KEY;
function form(o,pre,out=new URLSearchParams()){for(const[k,v]of Object.entries(o)){if(v==null)continue;const n=pre?`${pre}[${k}]`:k;typeof v==='object'?form(v,n,out):out.append(n,String(v))}return out}
async function call(method,path,data){const r=await fetch(BASE()+path,{method,headers:{authorization:'Bearer '+E.STRIPE_KEY,'content-type':'application/x-www-form-urlencoded'},body:method==='GET'||!data?undefined:form(data).toString()});
 const j=await r.json();if(!r.ok)throw new Error('stripe: '+(j.error&&j.error.message||r.status));return j}
const join=(u,q)=>u+(u.includes('?')?'&':'?')+q;
async function checkout(x,merchantName,site){
 const sub=x.mode==='subscription',li={price_data:{currency:x.currency.toLowerCase(),unit_amount:x.amount,product_data:{name:x.order?`${merchantName} order ${x.order}`:merchantName}},quantity:1};
 if(sub)li.price_data.recurring={interval:x.interval||'month'};
 const meta={pay_id:x.id};
 const d={mode:sub?'subscription':'payment',line_items:{0:li},client_reference_id:x.id,metadata:meta,customer_email:x.email,
  success_url:x.return_url?join(x.return_url,`pay_id=${x.id}&status=paid`):`${site}/pay/${x.id}`,
  cancel_url:x.return_url?join(x.return_url,`pay_id=${x.id}&status=canceled`):`${site}/pay/${x.id}`};
 d[sub?'subscription_data':'payment_intent_data']={metadata:meta};
 const s=await call('POST','/v1/checkout/sessions',d);return {id:s.id,url:s.url}}
const refund=pi=>call('POST','/v1/refunds',{payment_intent:pi});
const cancelSub=id=>call('DELETE','/v1/subscriptions/'+id);
// Stripe-Signature: t=...,v1=... ; HMAC-SHA256 of "t.rawbody"; reject if older than 5 min
function verify(raw,header,secret=E.STRIPE_WHSEC,now=Date.now()){if(!secret||!header)return false;
 const p=Object.fromEntries(header.split(',').map(s=>s.split('=')));const t=+p.t;if(!t||Math.abs(now/1000-t)>300)return false;
 const want=crypto.createHmac('sha256',secret).update(`${p.t}.${raw}`).digest('hex');
 return header.split(',').filter(s=>s.startsWith('v1=')).some(s=>{const a=Buffer.from(s.slice(3)),b=Buffer.from(want);return a.length===b.length&&crypto.timingSafeEqual(a,b)})}
// Turn a Stripe event into the gateway's own simple event (see adapters/README.md)
function normalize(raw,headers){
 if(!verify(raw,headers['stripe-signature']))return {bad:true};
 const ev=JSON.parse(raw),o=ev.data.object,e={id:ev.id};
 switch(ev.type){
  case 'checkout.session.completed':if(o.payment_status!=='paid'&&o.payment_status!=='no_payment_required')return e;
   return {...e,type:'paid',pay_id:o.client_reference_id||(o.metadata||{}).pay_id,ref:o.payment_intent||o.subscription,pi:o.payment_intent,sub:o.mode==='subscription'?o.subscription:undefined};
  case 'checkout.session.expired':case 'checkout.session.async_payment_failed':return {...e,type:'failed',pay_id:o.client_reference_id};
  case 'invoice.paid':return o.billing_reason==='subscription_cycle'?{...e,type:'renewed',sub:o.subscription,amount:o.amount_paid}:e;
  case 'invoice.payment_failed':return {...e,type:'renewal_failed',sub:o.subscription,amount:o.amount_due};
  case 'customer.subscription.deleted':return {...e,type:'canceled',sub:o.id,reason:o.cancellation_details&&o.cancellation_details.reason};
  case 'charge.refunded':return {...e,type:'refunded',pi:o.payment_intent};
 } return e;}
module.exports={name:'stripe',on,checkout,refund,cancelSub,normalize,verify};
