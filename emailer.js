// Per-store email. Every account picks its OWN sender (Velour shared, Resend, SendGrid, Mailgun, Postmark, Brevo, Mailjet, SparkPost),
// switches automatic emails on or off, edits the words, and sends to any customer. Keys are saved encrypted. Provider calls are untested against real accounts.
const lib=require('./lib'),mail=require('./mail');
const ex=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const K=['key','API key'],F=['from','From email (must be allowed by your provider)'];
const PROVIDERS={
 velour:{label:'Velour (no setup)',hint:'Works at once. Sent from Velour with your store name. Replies go to your own email.',fields:[['reply','Your reply email']]},
 resend:{label:'Resend',fields:[K,F]},
 sendgrid:{label:'SendGrid',fields:[K,F]},
 mailgun:{label:'Mailgun',fields:[K,['domain','Mailgun domain, like mg.yourshop.com'],F,['region','Region: us or eu']]},
 postmark:{label:'Postmark',fields:[['key','Server token'],F]},
 brevo:{label:'Brevo',fields:[K,F]},
 mailjet:{label:'Mailjet',fields:[['key','API key'],['secret','Secret key'],F]},
 sparkpost:{label:'SparkPost',fields:[K,F]}};
const EVENTS={
 'payment.paid':{label:'Thank you after a purchase',color:'green',subject:'Thank you for your order, {{name}}',body:'Hi {{name}},\n\nThank you. We got your payment of {{amount}} for {{order}}.\n\nWith thanks,\n{{store}}'},
 'payment.failed':{label:'Payment did not go through',color:'red',subject:'Your payment did not go through',body:'Hi {{name}},\n\nYour payment of {{amount}} did not go through. No problem. You can try again here:\n{{link}}\n\n{{store}}'},
 'payment.refunded':{label:'Refund sent',color:'blue',subject:'Your refund from {{store}}',body:'Hi {{name}},\n\nWe refunded {{amount}}. Your bank may take a few days to show it.\n\n{{store}}'},
 'invoice.paid':{label:'Membership renewed',color:'purple',subject:'Your membership was renewed',body:'Hi {{name}},\n\nYour membership at {{store}} renewed. We charged {{amount}}.\n\nThank you,\n{{store}}'},
 'invoice.failed':{label:'Renewal failed',color:'amber',subject:'We could not renew your membership',body:'Hi {{name}},\n\nWe could not charge your card for your membership at {{store}}. We will try again soon. You can update your card with us at any time.\n\n{{store}}'},
 'subscription.canceled':{label:'Membership ended',color:'red',subject:'Your membership has ended',body:'Hi {{name}},\n\nYour membership at {{store}} has ended. You are always welcome back.\n\n{{store}}'},
 'payment.request':{label:'Pay request',color:'amber',subject:'Payment request from {{store}}',body:'Hi {{name}},\n\n{{store}} sent you a payment request for {{amount}}.\nPay safely here:\n{{link}}\n\nThank you.'}};
const cfgOf=a=>{try{return a&&a.mailcfg?JSON.parse(lib.dec(a.mailcfg)):{provider:'velour'}}catch{return {provider:'velour'}}};
const sane=(s,n=200)=>String(s||'').replace(/[\r\n\0]/g,' ').trim().slice(0,n);
const mailOk=s=>/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s);
const fill=(t,v)=>String(t).replace(/\{\{(\w+)\}\}/g,(m,k)=>v[k]==null?'':String(v[k]));
const html=(store,color,text)=>`<div style="background:#eef1ee;padding:28px 14px;font-family:Inter,Arial,sans-serif"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #dfe4e0;border-radius:18px;padding:30px"><div style="letter-spacing:.28em;font-size:11px;color:#6b7772;text-transform:uppercase;margin-bottom:18px">${ex(store)}</div><div style="font-size:15px;line-height:1.65;color:#18211e;white-space:pre-line">${ex(text).replace(/(https?:\/\/[^\s<]+)/g,`<a href="$1" style="color:${color}">$1</a>`)}</div></div></div>`;
async function post(url,headers,body,form){const r=await fetch(url,{method:'POST',headers:{...headers,...(form?{}:{'content-type':'application/json'})},body:form?new URLSearchParams(body):JSON.stringify(body),signal:AbortSignal.timeout(15000)});const t=await r.text();return {ok:r.ok,status:r.status,text:t.slice(0,200)}}
const basic=(a,b)=>'Basic '+Buffer.from(a+':'+b).toString('base64');
async function viaProvider(c,m){const {to,subject,text,html:h,fromName,replyTo}=m,fromE=sane(c.from,120),nm=sane(fromName,60)||'Store';
 switch(c.provider){
  case 'resend':return post('https://api.resend.com/emails',{authorization:'Bearer '+c.key},{from:`${nm} <${fromE}>`,to:[to],subject,text,html:h,reply_to:replyTo||undefined});
  case 'sendgrid':return post('https://api.sendgrid.com/v3/mail/send',{authorization:'Bearer '+c.key},{personalizations:[{to:[{email:to}]}],from:{email:fromE,name:nm},reply_to:replyTo?{email:replyTo}:undefined,subject,content:[{type:'text/plain',value:text},{type:'text/html',value:h}]});
  case 'mailgun':{const dom=String(c.domain||'').replace(/[^a-z0-9.-]/gi,''),host=String(c.region).toLowerCase()==='eu'?'api.eu.mailgun.net':'api.mailgun.net';return post(`https://${host}/v3/${dom}/messages`,{authorization:basic('api',c.key)},{from:`${nm} <${fromE}>`,to,subject,text,html:h,...(replyTo?{'h:Reply-To':replyTo}:{})},true)}
  case 'postmark':return post('https://api.postmarkapp.com/email',{'x-postmark-server-token':c.key,accept:'application/json'},{From:`${nm} <${fromE}>`,To:to,Subject:subject,TextBody:text,HtmlBody:h,ReplyTo:replyTo||undefined});
  case 'brevo':return post('https://api.brevo.com/v3/smtp/email',{'api-key':c.key},{sender:{name:nm,email:fromE},to:[{email:to}],subject,textContent:text,htmlContent:h,replyTo:replyTo?{email:replyTo}:undefined});
  case 'mailjet':return post('https://api.mailjet.com/v3.1/send',{authorization:basic(c.key,c.secret)},{Messages:[{From:{Email:fromE,Name:nm},To:[{Email:to}],Subject:subject,TextPart:text,HTMLPart:h,ReplyTo:replyTo?{Email:replyTo}:undefined}]});
  case 'sparkpost':return post('https://api.sparkpost.com/api/v1/transmissions',{authorization:c.key},{content:{from:{email:fromE,name:nm},subject,text,html:h,reply_to:replyTo||undefined},recipients:[{address:to}]});
  default:{const r=await mail.send({to,subject,text,html:h,replyTo,fromName:nm});return {ok:!!r.ok,status:r.skipped?0:200,text:r.skipped?'Velour mail is not switched on yet':''}}}}
// Send one email for an account. Logs it so the customer page can show it.
async function send(store,a,{to,subject,text,customer,event,storeName,color}){
 to=sane(to,120);if(!mailOk(to))return {ok:false,error:'That email address does not look right.'};
 const c=cfgOf(a),nm=storeName||a.name||'Store',reply=c.provider==='velour'?(c.reply||undefined):(c.from||undefined);
 let r;try{r=await viaProvider(c,{to,subject:sane(subject,200),text,html:html(nm,color||'#2c4a3e',text),fromName:nm,replyTo:reply})}catch(e){r={ok:false,text:e.message}}
 await store.put('msg',{id:'msg_'+Math.random().toString(36).slice(2,12)+Date.now().toString(36),acct:a.id,cid:customer,to,subject:sane(subject,200),text:String(text).slice(0,4000),event:event||'manual',ok:!!r.ok,err:r.ok?undefined:String(r.text||'').slice(0,160),provider:c.provider||'velour',created:Date.now()});
 return {ok:!!r.ok,error:r.ok?undefined:('The email service said: '+String(r.text||r.status||'no answer').slice(0,120))}}
const tplOf=(a,ev)=>{const d=EVENTS[ev],t=(a.mailtpl&&a.mailtpl[ev])||{};return {on:t.on===undefined?ev!=='payment.request':!!t.on,subject:t.subject||d.subject,body:t.body||d.body}};
// Called from the payment hooks. Never throws.
async function onEvent(store,x,type,BASE,cidOf){try{
 if(!EVENTS[type]||!x||!x.email||x.practice)return;const a=await store.get('account',x.acct);if(!a)return;const t=tplOf(a,type);if(!t.on)return;
 const m=x.merchant?await store.get('merchant',x.merchant):null,name=(m&&m.name)||a.name||'our store',amount=lib.fromMinor?`${(lib.fromMinor(x.amount,x.currency)).toFixed(lib.digits?lib.digits(x.currency):2)} ${x.currency}`:String(x.amount);
 const v={name:x.name||String(x.email).split('@')[0],amount,order:x.order||x.description||'your order',store:name,link:x.id&&x.id.startsWith('pay_')?`${BASE}/pay/${x.id}`:''};
 await send(store,a,{to:x.email,subject:fill(t.subject,v),text:fill(t.body,v),customer:cidOf(x.acct,x.email),event:type,storeName:name,color:(m&&m.brand&&m.brand.color)||undefined})}catch{}}
module.exports={PROVIDERS,EVENTS,cfgOf,tplOf,send,onEvent,fill,sane,mailOk};
