// Shared toolkit: currencies, tax, fraud checks, encryption for saved bank keys.
const crypto=require('crypto'),E=process.env;
const CURRENCIES=Intl.supportedValuesOf('currency');
const digits=c=>new Intl.NumberFormat('en',{style:'currency',currency:c}).resolvedOptions().maximumFractionDigits;
const toMinor=(major,c)=>Math.round(parseFloat(major)*10**digits(c));
const fromMinor=(minor,c)=>minor/10**digits(c);
// Standard sales tax / VAT / GST rates by country (percent). Starting points only: every store can override, and your accountant has the final say.
const RATES={AU:10,NZ:15,GB:20,IE:23,DE:19,FR:20,IT:22,ES:21,NL:21,BE:21,AT:20,PT:23,SE:25,DK:25,NO:25,FI:25.5,PL:23,CZ:21,GR:24,HU:27,RO:21,BG:20,HR:25,SK:23,SI:22,LT:21,LV:21,EE:24,LU:17,MT:18,CY:19,CH:8.1,CA:5,JP:10,SG:9,IN:18,ZA:15,MX:16,AE:5,SA:15,KR:10,TH:7,ID:11,TR:20,IL:18,US:0};
const JURISDICTIONS=Object.keys(RATES).length;
// mode: off | exclusive (tax added on top) | inclusive (tax already in the price)
function tax(amount,t,country,state){t=t||{};const mode=t.mode||'off';if(mode==='off')return {subtotal:amount,tax:0,rate:0,total:amount};
 const o=t.rates||{},c=String(country||t.home||'').toUpperCase(),st=String(state||'').toUpperCase();
 const rate=+(o[c+'-'+st]??o[c]??RATES[c]??0);const sub=mode==='inclusive'?Math.round(amount/(1+rate/100)):amount;
 const tx=mode==='inclusive'?amount-sub:Math.round(amount*rate/100);return {subtotal:sub,tax:tx,rate,total:mode==='inclusive'?amount:amount+tx}}
const parseRates=s=>{const o={};String(s||'').split(/[\s,;]+/).forEach(p=>{const m=p.match(/^([A-Za-z]{2}(?:-[A-Za-z0-9]{1,3})?)=(\d{1,2}(?:\.\d{1,3})?)$/);if(m)o[m[1].toUpperCase()]=+m[2]});return o};
const DISPOSABLE=['mailinator.com','guerrillamail.com','10minutemail.com','tempmail.com','yopmail.com','trashmail.com','sharklasers.com','throwawaymail.com'];
// Fraud rules. Returns {score, flags, decision: allow|review|block}. Rules, not machine learning.
function risk({amount,country,email,ip,rec},r){r=r||{};const flags=[];let score=0;const add=(n,f)=>{score+=n;flags.push(f)};
 if(r.blocked&&country&&r.blocked.includes(String(country).toUpperCase()))add(100,'blocked country');
 if(r.max_amount&&amount>r.max_amount)add(100,'above your limit');
 const now=Date.now(),recent=(rec&&rec.times||[]).filter(t=>t>now-6e5),fails=(rec&&rec.fails||[]).filter(t=>t>now-6e5);
 if(recent.length>=(r.velocity||6))add(100,'too many attempts');
 if(fails.length>=3)add(100,'card testing pattern');else if(fails.length===2)add(30,'repeated declines');
 if(email&&DISPOSABLE.includes(String(email).split('@')[1]))add(60,'throwaway email');
 if(r.review_over&&amount>r.review_over)add(50,'large amount');
 return {score,flags,decision:score>=100?'block':score>=50?'review':'allow'}}
const key=()=>crypto.createHash('sha256').update(E.ENC_KEY||E.SESSION_SECRET||(E.VERCEL?(()=>{throw new Error('ENC_KEY missing')})():'dev-only-key')).digest();
const enc=t=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(),iv),b=Buffer.concat([c.update(t,'utf8'),c.final()]);return [iv,c.getAuthTag(),b].map(x=>x.toString('base64')).join('.')};
const dec=t=>{const[iv,tag,b]=t.split('.').map(x=>Buffer.from(x,'base64')),d=crypto.createDecipheriv('aes-256-gcm',key(),iv);d.setAuthTag(tag);return Buffer.concat([d.update(b),d.final()]).toString('utf8')};
const csv=rows=>rows.map(r=>r.map(v=>{v=String(v==null?'':v);if(/^[\s\u00a0\u200b]*[=+\-@]|^[\t\r]/.test(v))v="'"+v;return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n');
module.exports={CURRENCIES,digits,toMinor,fromMinor,RATES,JURISDICTIONS,tax,parseRates,risk,enc,dec,csv};
