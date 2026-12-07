// Shopify bridge: a customer's order -> Velour pay link -> order marked Paid in Shopify.
// Works with a merchant's own custom app (Admin API token). No Shopify payments approval needed.
const crypto=require('crypto');
const VER=()=>process.env.SHOPIFY_API_VERSION||'2026-07';
const base=shop=>process.env.SHOPIFY_BASE||`https://${shop}`;
const shopOk=s=>!!process.env.SHOPIFY_BASE||/^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(s);
const cleanShop=s=>String(s||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');
async function gql(c,query,variables){const r=await fetch(`${base(c.shop)}/admin/api/${VER()}/graphql.json`,{method:'POST',headers:{'content-type':'application/json','x-shopify-access-token':c.token},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(15000),redirect:'error'});
 if(r.status===401||r.status===403)throw new Error('Shopify refused the token. Check the Admin API access token and its permissions (read and write orders).');
 const j=await r.json().catch(()=>({}));if(!r.ok||j.errors)throw new Error('Shopify error: '+JSON.stringify(j.errors||r.status).slice(0,160));return j.data}
const verify=(raw,hmac,secret)=>{if(!secret||!hmac)return false;const w=crypto.createHmac('sha256',secret).update(raw).digest('base64'),a=Buffer.from(String(hmac)),b=Buffer.from(w);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
async function check(c){const d=await gql(c,'{ shop { name } }');return d.shop.name}
async function register(c,url){const d=await gql(c,'mutation($u:URL!){ webhookSubscriptionCreate(topic:ORDERS_CREATE, webhookSubscription:{callbackUrl:$u, format:JSON}){ webhookSubscription{ id } userErrors{ message } } }',{u:url});
 const e=d.webhookSubscriptionCreate.userErrors;if(e&&e.length&&!/already been taken/i.test(e[0].message))throw new Error('Could not set up the Shopify webhook: '+e[0].message);return true}
async function markPaid(c,gid){const d=await gql(c,'mutation($i:OrderMarkAsPaidInput!){ orderMarkAsPaid(input:$i){ order{ id } userErrors{ message } } }',{i:{id:gid}});
 const e=d.orderMarkAsPaid.userErrors;if(e&&e.length&&!/already|paid/i.test(e[0].message))throw new Error(e[0].message);return true}
const note=(c,gid,text)=>gql(c,'mutation($i:OrderInput!){ orderUpdate(input:$i){ userErrors{ message } } }',{i:{id:gid,note:text}}).catch(()=>{});
const instructions=(site,merId)=>`Pay securely by card or bank here: ${site}/s/${merId}  (enter your order number and email)`;
module.exports={gql,verify,check,register,markPaid,note,shopOk,cleanShop,instructions};
