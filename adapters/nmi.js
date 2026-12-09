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
 const r=await direct(cfg,{type:'validate'});if(/authentication failed|api key not found|invalid|not found|denied/i.test(r.responsetext||'')||!r.responsetext)throw new Error('NMI refused that security key ('+(r.responsetext||'no answer')+'). Check it letter for letter, capitals too.');return {whsec:'',mode:c.mode==='test'?'test':'live'}}
async function checkout(cfg,x,name,site,ctx={}){
 const first=x.name?x.name.split(' ')[0]:'',last=x.name?x.name.split(' ').slice(1).join(' '):'';
 const t=await three(cfg,`<sale>${tag('api-key',cfg.key)}${tag('redirect-url',ctx.returnUrl)}${tag('amount',major(x.amount,x.currency))}${tag('currency',x.currency)}${tag('order-id',x.id)}${tag('order-description',x.description||(x.order?`${name} order ${x.order}`:name))}<billing>${tag('first-name',first)}${tag('last-name',last)}${tag('email',x.email)}</billing>${x.mode==='subscription'?'<add-customer></add-customer>':''}</sale>`);
 if(field(t,'result')!=='1'||!field(t,'form-url'))throw new Error('NMI said: '+(field(t,'result-text')||'could not start the payment'));
 return {id:x.id,form:field(t,'form-url'),tok:(cfg.c&&cfg.c.tokkey)||undefined,country:(cfg.c&&cfg.c.country)||undefined,own:ownPub(cfg)}}
async function complete(cfg,token){const t=await three(cfg,`<complete-action>${tag('api-key',cfg.key)}${tag('token-id',token)}</complete-action>`);
 return {ok:field(t,'result')==='1',ref:field(t,'transaction-id'),vault:field(t,'customer-vault-id'),text:field(t,'result-text')||'Declined',orderid:field(t,'order-id'),amount:field(t,'amount'),last4:(field(t,'cc-number')||'').slice(-4)||undefined}}
async function refund(cfg,ref){const r=await direct(cfg,{type:'refund',transactionid:ref});if(r.response!=='1')throw new Error('NMI refund failed: '+(r.responsetext||'unknown'))}
// Charge a card saved in NMI's Customer Vault (used for subscription renewals).
async function chargeVault(cfg,vaultId,amount,currency,orderid){const r=await direct(cfg,{type:'sale',customer_vault_id:vaultId,amount:major(amount,currency),currency,orderid});return {ok:r.response==='1',ref:r.transactionid,text:r.responsetext}}
// Your OWN Apple Pay / Google Pay registration. Velour only relays the encrypted wallet token to NMI; NMI decrypts it. Velour never sees a card number.
const ownPub=cfg=>{const o=cfg.c&&cfg.c.own;if(!o)return undefined;return {apple:!!(o.appleMid&&o.appleCert&&o.appleKey)||undefined,appleName:o.appleName||undefined,google:o.gmid&&o.gwid?{gmid:o.gmid,gwid:o.gwid}:undefined}};
const https=require('https');
// Apple asks the merchant's server to prove who it is. Only apple.com addresses, only with the account's own certificate.
function appleSession(cfg,validationUrl,host){const o=cfg.c&&cfg.c.own;return new Promise((ok,no)=>{let u;try{u=new URL(validationUrl)}catch{return no(new Error('bad address'))}
 if(u.protocol!=='https:'||!/(^|\.)apple\.com$/i.test(u.hostname)&&u.href!==process.env.APPLE_VALIDATE_BASE)return no(new Error('not an Apple address'));
 const body=JSON.stringify({merchantIdentifier:o.appleMid,displayName:o.appleName||'Store',initiative:'web',initiativeContext:host});
 const t=process.env.APPLE_VALIDATE_BASE?new URL(process.env.APPLE_VALIDATE_BASE):u;
 const r=https.request({host:t.hostname,port:t.port||443,path:t.pathname,method:'POST',cert:o.appleCert,key:o.appleKey,headers:{'content-type':'application/json','content-length':Buffer.byteLength(body)},timeout:15000,rejectUnauthorized:!process.env.APPLE_VALIDATE_BASE},res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>{try{res.statusCode===200?ok(JSON.parse(d)):no(new Error('Apple refused: '+res.statusCode))}catch{no(new Error('bad answer'))}})});
 r.on('error',e=>no(e));r.on('timeout',()=>r.destroy(new Error('timeout')));r.end(body)})}
async function chargeWallet(cfg,x,kind,data){const f=kind==='apple'?{applepay_payment_data:data}:{googlepay_payment_data:data};const r=await direct(cfg,{type:'sale',...f,amount:major(x.amount,x.currency),currency:x.currency,orderid:x.id,email:x.email||''});return {ok:r.response==='1',ref:r.transactionid,text:r.responsetext}}
// wallet payment (Apple Pay, Google Pay): the browser gives NMI's Collect.js token, the server charges it
async function chargeToken(cfg,x,token){const r=await direct(cfg,{type:'sale',payment_token:token,amount:major(x.amount,x.currency),currency:x.currency,orderid:x.id,email:x.email||''});return {ok:r.response==='1',ref:r.transactionid,text:r.responsetext}}
module.exports={name:'nmi',label:'NMI',connect,checkout,complete,chargeToken,chargeWallet,appleSession,refund,chargeVault,cancelSub:async()=>{},normalize:()=>({bad:true}),vaultCapable:true};
