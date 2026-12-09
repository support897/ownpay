// Connect ANY bank or processor that has a web API with a hosted payment page. No code: the owner fills in a form.
// cfg = {key, whsec, c:{label, checkout_url, auth_header, auth_prefix, body, url_path, id_path, sig_header, event_path, paid, failed, refunded, ref_path, pay_id_path, refund_url, refund_body, mode}}
const crypto=require('crypto');
const get=(o,p)=>String(p||'').split('.').filter(Boolean).reduce((a,k)=>a==null?a:a[k],o);
// The server will call this address, so refuse local or private ones.
function hostOk(u){let x;try{x=new URL(u)}catch{return false}if(process.env.ALLOW_PRIVATE_BANK_HOSTS==='1')return /^https?:$/.test(x.protocol);
 if(x.protocol!=='https:')return false;const h=x.hostname.toLowerCase();
 if(h==='localhost'||h.endsWith('.local')||h.endsWith('.internal')||h.endsWith('.localhost')||!h.includes('.'))return false;
 if(/^\d+\.\d+\.\d+\.\d+$/.test(h)){const[a,b]=h.split('.').map(Number);if(a===10||a===127||a===0||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127))return false}
 if(h.includes(':')||h.startsWith('['))return false;return true}
// Also resolve the name and refuse private answers (stops DNS tricks).
const isPriv=ip=>/^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^(::1|fc|fd|fe80|::ffff:(10|127|169\.254|192\.168))/i.test(ip)||/^22[4-9]|^2[3-5]\d/.test(ip);
async function hostOkDns(u){if(!hostOk(u))return false;if(process.env.ALLOW_PRIVATE_BANK_HOSTS==='1')return true;try{const r=await require('dns').promises.lookup(new URL(u).hostname,{all:true});return r.length>0&&!r.some(x=>isPriv(x.address))}catch{return false}}
function fill(t,vars){if(typeof t==='string'){const m=t.match(/^\{\{(\w+)\}\}$/);if(m&&m[1] in vars)return vars[m[1]];return t.replace(/\{\{(\w+)\}\}/g,(_,k)=>k in vars?String(vars[k]):'')}
 if(Array.isArray(t))return t.map(v=>fill(v,vars));if(t&&typeof t==='object')return Object.fromEntries(Object.entries(t).map(([k,v])=>[k,fill(v,vars)]));return t}
const DEFAULT_BODY='{"amount":"{{amount}}","currency":"{{currency}}","reference":"{{id}}","description":"{{description}}","customer_email":"{{email}}","success_url":"{{return_url}}","cancel_url":"{{cancel_url}}"}';
async function call(cfg,url,bodyStr,vars){const c=cfg.c;if(!hostOk(url))throw new Error('Bank address is not allowed. It must be a public https address.');
 let b;try{b=fill(JSON.parse(bodyStr||DEFAULT_BODY),vars)}catch{throw new Error('The request body is not valid JSON.')}
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',[c.auth_header||'Authorization']:(c.auth_prefix==null?'Bearer ':c.auth_prefix)+cfg.key},body:JSON.stringify(b),signal:AbortSignal.timeout(20000),redirect:'error'});
 const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={}}if(!r.ok)throw new Error('Your bank said '+r.status+(j.message||j.error&&(j.error.message||j.error)?': '+String(j.message||(j.error.message||j.error)).slice(0,120):''));return j}
async function connect(cfg){const c=cfg.c||{};if(!hostOk(c.checkout_url))throw new Error('Checkout address must be a public https address.');if(!cfg.key)throw new Error('Paste the secret key your bank gave you.');
 if(c.refund_url&&!hostOk(c.refund_url))throw new Error('Refund address must be a public https address.');if(!c.url_path)throw new Error('Say where in the bank reply the payment page address is (for example url).');
 try{JSON.parse(c.body||DEFAULT_BODY)}catch{throw new Error('The request body is not valid JSON.')}
 return {whsec:cfg.whsec||'',mode:c.mode==='live'?'live':'test'}}
async function checkout(cfg,x,name,site){if(x.mode==='subscription')throw new Error('Repeating payments are not supported on this bank connection yet. Use a one-time price.');
 const c=cfg.c,{fromMinor}=require('../lib'),cancel=x.return_url||`${site}/pay/${x.id}`;
 const j=await call(cfg,c.checkout_url,c.body,{amount:x.amount,amount_major:fromMinor(x.amount,x.currency),currency:x.currency,currency_lower:x.currency.toLowerCase(),id:x.id,email:x.email||'',description:x.description||(x.order?`${name} order ${x.order}`:name),merchant:name,return_url:x.return_url?x.return_url+(x.return_url.includes('?')?'&':'?')+`pay_id=${x.id}&status=paid`:`${site}/pay/${x.id}`,cancel_url:cancel,order:x.order||''});
 const url=get(j,c.url_path);if(typeof url!=='string'||!/^https:\/\//.test(url))throw new Error('Your bank did not return a payment page address at "'+c.url_path+'".');return {id:String(get(j,c.id_path)||x.id),url}}
async function refund(cfg,ref){const c=cfg.c;if(!c.refund_url)throw new Error('This bank connection has no refund address. Refund at your bank, then it is safe to ignore this payment.');
 await call(cfg,c.refund_url,c.refund_body||'{"payment":"{{ref}}"}',{ref})}
const cancelSub=async()=>{};
function verify(raw,header,secret){if(!secret||!header)return false;const v=String(header).replace(/^sha256=/,'').trim();const mk=()=>crypto.createHmac('sha256',secret).update(raw),hex=mk().digest('hex'),b64=mk().digest('base64');
 return [hex,b64].some(w=>{const a=Buffer.from(v),b=Buffer.from(w);return a.length===b.length&&crypto.timingSafeEqual(a,b)})}
function normalize(cfg,raw,headers){const c=cfg.c||{};if(!verify(raw,headers[String(c.sig_header||'x-signature').toLowerCase()],cfg.whsec))return {bad:true};
 let j;try{j=JSON.parse(raw)}catch{return {bad:true}}const list=s=>String(s||'').split(',').map(v=>v.trim()).filter(Boolean),ev=String(get(j,c.event_path)),id=get(j,c.event_id_path)||crypto.createHash('sha256').update(raw).digest('hex').slice(0,24);
 const pay_id=get(j,c.pay_id_path),ref=String(get(j,c.ref_path)||pay_id||'');
 if(list(c.paid).includes(ev))return {id,type:'paid',pay_id,ref,pi:ref};if(list(c.failed).includes(ev))return {id,type:'failed',pay_id};if(list(c.refunded).includes(ev))return {id,type:'refunded',pi:ref};return {id}}
module.exports={name:'custom',label:'Custom bank',connect,checkout,refund,cancelSub,normalize,verify,hostOk,hostOkDns,DEFAULT_BODY};
