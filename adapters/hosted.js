// Gateway's own hosted page (NMI Collect Checkout link, TagadaPay checkout link, any gateway). The owner pastes the page address.
// Velour sends the customer there with the order details filled in. Velour cannot see the result, so the owner presses "Mark paid".
const fill=(t,x)=>String(t).replace(/\{(amount|amount_minor|currency|order|id|email)\}/g,(m,k)=>encodeURIComponent({amount:(x.amount/Math.pow(10,require('../lib').digits(x.currency))).toFixed(require('../lib').digits(x.currency)),amount_minor:x.amount,currency:x.currency,order:x.order||x.id,id:x.id,email:x.email||''}[k]));
const connect=async cfg=>{const u=String(cfg.c&&cfg.c.url||'').trim();if(!/^https:\/\/[^\s]+$/i.test(u))throw new Error('Paste the gateway page address. It must start with https://');return {whsec:'',mode:'live'}};
async function checkout(cfg,x){if(x.mode==='subscription')throw new Error('Repeating payments need a card gateway. Use a one-time price.');return {id:x.id,url:fill(cfg.c.url,x)}}
module.exports={name:'hosted',label:"Gateway's own page",connect,checkout,refund:async()=>({manual:true}),cancelSub:async()=>{},normalize:()=>({bad:true}),fill};
