// PayPal (Orders v2): customer approves on PayPal's own page, Velour captures when they return. Each account uses its own PayPal keys.
// Built from PayPal's public Orders v2 and Payments v2 docs. Tested against a stand-in PayPal only; try a sandbox payment first.
const lib=require('../lib');
const base=cfg=>process.env.PAYPAL_BASE||(cfg.c&&cfg.c.mode==='test'?'https://api-m.sandbox.paypal.com':'https://api-m.paypal.com');
const major=(a,c)=>lib.fromMinor(a,c).toFixed(lib.digits(c));
async function call(cfg,method,path,body,extra){const tk=await token(cfg);const r=await fetch(base(cfg)+path,{method,headers:{authorization:'Bearer '+tk,'content-type':'application/json',...extra},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000),redirect:'error'});let j={};try{j=await r.json()}catch{}return {ok:r.ok,st:r.status,j}}
async function token(cfg){const r=await fetch(base(cfg)+'/v1/oauth2/token',{method:'POST',headers:{authorization:'Basic '+Buffer.from(cfg.c.client+':'+cfg.key).toString('base64'),'content-type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(20000),redirect:'error'});const j=await r.json().catch(()=>({}));if(!r.ok||!j.access_token)throw new Error('PayPal refused those keys.');return j.access_token}
async function connect(cfg){if(!cfg.key||!(cfg.c&&cfg.c.client))throw new Error('Paste your PayPal Client ID and Secret.');await token(cfg);return {whsec:'',mode:cfg.c.mode==='test'?'test':'live'}}
async function checkout(cfg,x,name,site,ctx={}){if(x.mode==='subscription')throw new Error('Repeating payments need a card gateway. PayPal here takes one-time payments.');
 const r=await call(cfg,'POST','/v2/checkout/orders',{intent:'CAPTURE',purchase_units:[{custom_id:x.id,invoice_id:x.id,description:String(x.description||name||'Order').slice(0,120),amount:{currency_code:x.currency,value:major(x.amount,x.currency)}}],payment_source:{paypal:{experience_context:{brand_name:String(name||'Store').slice(0,100),user_action:'PAY_NOW',shipping_preference:'NO_SHIPPING',return_url:ctx.returnUrl,cancel_url:`${site}/pay/${x.id}`}}}},{'PayPal-Request-Id':'velour-'+x.id});
 const l=r.ok&&(r.j.links||[]).find(k=>k.rel==='payer-action'||k.rel==='approve');if(!l)throw new Error('PayPal said: '+((r.j&&(r.j.message||r.j.name))||'could not start the payment'));return {id:r.j.id,url:l.href}}
// called when the customer returns from PayPal with ?token=ORDER_ID
async function complete(cfg,orderId){const r=await call(cfg,'POST','/v2/checkout/orders/'+encodeURIComponent(orderId)+'/capture',null,{'PayPal-Request-Id':'velour-cap-'+orderId});
 const u=r.j&&r.j.purchase_units&&r.j.purchase_units[0],cap=u&&u.payments&&u.payments.captures&&u.payments.captures[0];
 if(!r.ok||!cap)return {ok:false,text:(r.j&&(r.j.message||r.j.name))||'PayPal payment not completed'};
 return {ok:cap.status==='COMPLETED',ref:cap.id,orderid:cap.invoice_id||cap.custom_id||u.custom_id||u.invoice_id,amount:cap.amount&&cap.amount.value,text:cap.status};}
async function refund(cfg,capId){const r=await call(cfg,'POST','/v2/payments/captures/'+encodeURIComponent(capId)+'/refund',{});if(!r.ok)throw new Error('PayPal refund failed: '+((r.j&&r.j.message)||r.st))}
module.exports={name:'paypal',label:'PayPal',connect,checkout,complete,refund,cancelSub:async()=>{},normalize:()=>({bad:true})};
