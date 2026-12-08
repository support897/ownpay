// NMI (and NMI-based gateways) using NMI's "Three Step Redirect" API: the customer's card goes from their browser
// straight to NMI, never through Velour. Subscriptions and repeat charges use NMI's Customer Vault.
// Built from NMI's public Three Step Redirect and Direct Post docs. Tested against a stand-in NMI only; confirm with a real NMI account.
const lib=require('../lib'),{hostOk}=require('./custom');
const host=cfg=>process.env.NMI_BASE||`https://${(cfg.c&&cfg.c.host)||'secure.nmi.com'}`;
const ex=s=>String(s==null?'':s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const un=s=>String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
const tag=(n,v)=>v==null||v===''?'':`<${n}>${ex(v)}</${n}>`;
const field=(t,n)=>{const m=t.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`));return m?un(m[1].trim()):undefined};
const major=(a,c)=>lib.fromMinor(a,c).toFixed(lib.digits(c));
async function three(cfg,body){const r=await fetch(host(cfg)+'/api/v2/three-step',{method:'POST',headers:{'content-type':'text/xml'},body:'<?xml version="1.0" encoding="UTF-8"?>'+body,signal:AbortSignal.timeout(20000),redirect:'error'});return r.text()}
async function direct(cfg,o){const r=await fetch(host(cfg)+'/api/transact.php',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({security_key:cfg.key,...o}).toString(),signal:AbortSignal.timeout(20000),redirect:'error'});return Object.fromEntries(new URLSearchParams(await r.text()))}
async function connect(cfg){const c=cfg.c||{};if(!cfg.key)throw new Error('Paste your NMI security key (API key).');if(c.host&&!hostOk('https://'+c.host))throw new Error('Gateway address must be a public name like secure.nmi.com.');
 const r=await direct(cfg,{type:'validate'});if(/authentication failed/i.test(r.responsetext||''))throw new Error('NMI refused that security key.');return {whsec:'',mode:c.mode==='test'?'test':'live'}}
async function checkout(cfg,x,name,site,ctx={}){
 const first=x.name?x.name.split(' ')[0]:'',last=x.name?x.name.split(' ').slice(1).join(' '):'';
 const t=await three(cfg,`<sale>${tag('api-key',cfg.key)}${tag('redirect-url',ctx.returnUrl)}${tag('amount',major(x.amount,x.currency))}${tag('currency',x.currency)}${tag('order-id',x.id)}${tag('order-description',x.description||(x.order?`${name} order ${x.order}`:name))}<billing>${tag('first-name',first)}${tag('last-name',last)}${tag('email',x.email)}</billing>${x.mode==='subscription'?'<add-customer></add-customer>':''}</sale>`);
 if(field(t,'result')!=='1'||!field(t,'form-url'))throw new Error('NMI said: '+(field(t,'result-text')||'could not start the payment'));
 return {id:x.id,form:field(t,'form-url'),tok:(cfg.c&&cfg.c.tokkey)||undefined,country:(cfg.c&&cfg.c.country)||undefined}}
async function complete(cfg,token){const t=await three(cfg,`<complete-action>${tag('api-key',cfg.key)}${tag('token-id',token)}</complete-action>`);
 return {ok:field(t,'result')==='1',ref:field(t,'transaction-id'),vault:field(t,'customer-vault-id'),text:field(t,'result-text')||'Declined',orderid:field(t,'order-id'),amount:field(t,'amount'),last4:(field(t,'cc-number')||'').slice(-4)||undefined}}
async function refund(cfg,ref){const r=await direct(cfg,{type:'refund',transactionid:ref});if(r.response!=='1')throw new Error('NMI refund failed: '+(r.responsetext||'unknown'))}
// Charge a card saved in NMI's Customer Vault (used for subscription renewals).
async function chargeVault(cfg,vaultId,amount,currency,orderid){const r=await direct(cfg,{type:'sale',customer_vault_id:vaultId,amount:major(amount,currency),currency,orderid});return {ok:r.response==='1',ref:r.transactionid,text:r.responsetext}}
// wallet payment (Apple Pay, Google Pay): the browser gives NMI's Collect.js token, the server charges it
async function chargeToken(cfg,x,token){const r=await direct(cfg,{type:'sale',payment_token:token,amount:major(x.amount,x.currency),currency:x.currency,orderid:x.id,email:x.email||''});return {ok:r.response==='1',ref:r.transactionid,text:r.responsetext}}
module.exports={name:'nmi',label:'NMI',connect,checkout,complete,chargeToken,refund,chargeVault,cancelSub:async()=>{},normalize:()=>({bad:true}),vaultCapable:true};
