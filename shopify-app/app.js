// Shopify offsite payments app for your own gateway.
// Env: GATEWAY (url), GATEWAY_KEY, GATEWAY_WHSEC, APP_URL (public url of this app), PORT
// Shop tokens live in tokens.json {"shop.myshopify.com":"shpat_..."} (written by the OAuth install, see README)
const http=require('http'),fs=require('fs'),crypto=require('crypto');
const E=process.env,PORT=E.PORT||4000,GW=E.GATEWAY,KEY=E.GATEWAY_KEY,WH=E.GATEWAY_WHSEC,APP=E.APP_URL||`http://localhost:${PORT}`,API=E.PAYMENTS_API_VERSION||'2026-01';
const SHOP_BASE=E.SHOPIFY_BASE; // test override, normally https://<shop>
const F='shopify-state.json',st=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{sessions:{},refunds:{}};const save=()=>fs.writeFileSync(F,JSON.stringify(st,null,2));
const tokens=()=>fs.existsSync('tokens.json')?JSON.parse(fs.readFileSync('tokens.json')):{};
const read=q=>new Promise(r=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{try{r({raw:d,json:JSON.parse(d||'{}')})}catch{r({raw:d,json:{}})}})});
const dg=c=>new Intl.NumberFormat('en',{style:'currency',currency:c}).resolvedOptions().maximumFractionDigits;
const cents=(a,c)=>Math.round(parseFloat(a)*10**dg(c||'USD'));
async function shopify(shop,query,variables){const t=tokens()[shop];if(!t)throw new Error('no token for '+shop);
 const r=await fetch(`${SHOP_BASE||'https://'+shop}/payments_apps/api/${API}/graphql.json`,{method:'POST',headers:{'content-type':'application/json','X-Shopify-Access-Token':t},body:JSON.stringify({query,variables})});
 return r.json();}
const RESOLVE=`mutation PaymentSessionResolve($id: ID!){paymentSessionResolve(id:$id){paymentSession{id nextAction{action context{... on PaymentSessionActionsRedirect{redirectUrl}}}} userErrors{field message}}}`;
const REJECT=`mutation PaymentSessionReject($id: ID!,$reason: PaymentSessionRejectionReasonInput!){paymentSessionReject(id:$id,reason:$reason){paymentSession{id nextAction{action context{... on PaymentSessionActionsRedirect{redirectUrl}}}} userErrors{field message}}}`;
const RREF=`mutation RefundSessionResolve($id: ID!){refundSessionResolve(id:$id){refundSession{id} userErrors{field message}}}`;
// finish a Shopify session exactly once; returns the URL to send the buyer to
async function finish(sid,paid){const s=st.sessions[sid];if(!s)return null;
 if(!s.done){const r=paid?await shopify(s.shop,RESOLVE,{id:s.gid}):await shopify(s.shop,REJECT,{id:s.gid,reason:{code:'PROCESSING_ERROR',merchantMessage:'Payment declined'}});
  const ps=(r.data&&(r.data.paymentSessionResolve||r.data.paymentSessionReject)||{}).paymentSession;
  if(!ps)throw new Error('shopify error '+JSON.stringify(r).slice(0,200));
  s.done=paid?'paid':'rejected';s.next=ps.nextAction&&ps.nextAction.context&&ps.nextAction.context.redirectUrl;save();}
 return s.next||s.cancel_url;}
http.createServer(async(q,s)=>{const u=new URL(q.url,APP),p=u.pathname,j=(c,o)=>{s.writeHead(c,{'content-type':'application/json'});s.end(JSON.stringify(o))};
 try{
 if(p==='/shopify/payment_session'&&q.method==='POST'){const {json:b}=await read(q);
  const shop=q.headers['shopify-shop-domain']||b.shop; if(!tokens()[shop])return j(403,{error:'shop not installed'});
  const r=await fetch(GW+'/v1/sessions',{method:'POST',headers:{authorization:'Bearer '+KEY},body:JSON.stringify({amount:cents(b.amount,b.currency),currency:b.currency,order_id:b.id,
    return_url:`${APP}/shopify/return?sid=${b.id}`,webhook_url:`${APP}/shopify/webhook`})}).then(r=>r.json());
  if(!r.url)return j(502,{error:'gateway'});
  st.sessions[b.id]={gid:b.gid,shop,gw:r.id,amount:b.amount,currency:b.currency,cancel_url:b.cancel_url};save();return j(200,{redirect_url:r.url});}
 if(p==='/shopify/return'){const sid=u.searchParams.get('sid'),paid=u.searchParams.get('status')==='paid';
  const to=await finish(sid,paid);if(!to)return j(404,{error:'unknown session'});s.writeHead(302,{location:to});return s.end();}
 if(p==='/shopify/webhook'&&q.method==='POST'){const {raw,json:d}=await read(q);
  if(crypto.createHmac('sha256',WH).update(raw).digest('hex')!==q.headers['x-signature']){s.writeHead(401);return s.end();}
  const sid=Object.keys(st.sessions).find(k=>st.sessions[k].gw===d.id);
  if(sid&&(d.type==='payment.paid'||d.type==='payment.failed'))await finish(sid,d.type==='payment.paid'); // backup if buyer never returns
  s.writeHead(200);return s.end('ok');}
 if(p==='/shopify/refund_session'&&q.method==='POST'){const {json:b}=await read(q);
  const shop=q.headers['shopify-shop-domain']||b.shop;if(st.refunds[b.id])return j(201,{ok:true});
  const orig=st.sessions[b.payment_id];if(!orig)return j(404,{error:'unknown payment'});
  st.refunds[b.id]='pending';save();j(201,{ok:true}); // Shopify needs 201 fast; finish async
  const rr=await fetch(`${GW}/v1/payments/${orig.gw}/refund`,{method:'POST',headers:{authorization:'Bearer '+KEY}}).then(r=>r.json());
  if(rr.status==='refunded'){await shopify(shop,RREF,{id:b.gid});st.refunds[b.id]='done';save();}return;}
 j(200,{ok:true,app:'ownpay-shopify'});
 }catch(e){console.error(e.message);if(!s.headersSent)j(500,{error:e.message})}
}).listen(PORT,()=>console.log('Shopify app on',APP));
