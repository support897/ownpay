// Security: two-step login (TOTP, RFC 6238, no outside service), one-time recovery codes, audit log, new-device alerts, device list.
const crypto=require('crypto');
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32=buf=>{let bits='',o='';for(const b of buf)bits+=b.toString(2).padStart(8,'0');for(let i=0;i<bits.length;i+=5)o+=B32[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return o};
const unb32=s=>{let bits='';for(const c of String(s).toUpperCase().replace(/=+$/,'')){const i=B32.indexOf(c);if(i<0)continue;bits+=i.toString(2).padStart(5,'0')}const o=[];for(let i=0;i+8<=bits.length;i+=8)o.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(o)};
const secret=()=>b32(crypto.randomBytes(20));
const hotp=(sec,n)=>{const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(n));const h=crypto.createHmac('sha1',unb32(sec)).update(b).digest(),o=h[19]&15,v=((h[o]&127)<<24|h[o+1]<<16|h[o+2]<<8|h[o+3])%1e6;return String(v).padStart(6,'0')};
const totpOk=(sec,code,now=Date.now())=>{code=String(code||'').replace(/\D/g,'');if(code.length!==6)return 0;const c=Math.floor(now/3e4);for(const d of [-1,0,1]){const a=Buffer.from(hotp(sec,c+d)),b=Buffer.from(code);if(crypto.timingSafeEqual(a,b))return c+d}return 0};
const uri=(sec,email)=>`otpauth://totp/Velour:${encodeURIComponent(email)}?secret=${sec}&issuer=Velour&digits=6&period=30`;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const newCodes=()=>{const plain=Array.from({length:8},()=>crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})(.{5})/,'$1-$2'));return {plain,hashed:plain.map(c=>sha(c.replace('-','')))}};
const useCode=(mfa,input)=>{const h=sha(String(input||'').toUpperCase().replace(/[^A-Z0-9]/g,''));const i=(mfa.rec||[]).indexOf(h);if(i<0)return false;mfa.rec.splice(i,1);return true};
const log=async(store,acct,who,what,ip)=>{try{await store.put('audit',{id:'au_'+Date.now().toString(36)+crypto.randomBytes(3).toString('hex'),acct,who:String(who||'').slice(0,80),what:String(what).slice(0,160),ip:ip?sha(ip).slice(0,8):'',created:Date.now()})}catch{}};
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fd=t=>new Date(t).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'});
function panel({user,sessions,audit,cur,flash,pending,codes}){const on=user.mfa&&user.mfa.on;
 const st=on?`<span class="pill paid">On</span>`:`<span class="pill pending">Off</span>`;
 const two=on?`<p style="color:var(--soft)">Two-step login is on. Recovery codes left: ${(user.mfa.rec||[]).length}.</p><form method=post action=/dashboard/security/2fa/off><label>Your password</label><input name=password type=password autocomplete=current-password required><label>Code from your app</label><input name=code inputmode=numeric maxlength=14 required><button class="ghost mini" style="margin-top:12px">Turn off</button></form>`
 :pending?`<ol style="color:var(--soft);padding-left:20px;line-height:1.7"><li>Open your authenticator app (Google Authenticator, 1Password, Authy).</li><li>Add a key by hand, or tap the link on your phone.</li><li>Type the 6 numbers it shows.</li></ol><p><b>Key:</b> <code style="word-break:break-all;user-select:all">${esc(pending.secret)}</code></p><p><a href="${esc(pending.uri)}">Open in my app (phone)</a></p><form method=post action=/dashboard/security/2fa/on><label>6-number code</label><input name=code inputmode=numeric maxlength=6 required autocomplete=one-time-code><button class=go style="width:auto;padding:0 28px;height:46px;margin-top:12px">Turn on</button></form>`
 :`<p style="color:var(--soft)">Adds a second lock. A thief with your password still cannot get in.</p><form method=post action=/dashboard/security/2fa/start><button class=go style="width:auto;padding:0 28px;height:46px">Set up two-step login</button></form>`;
 const rc=codes?`<div class="note" style="word-break:normal"><b>Save these recovery codes now. They show once.</b><br>${codes.map(c=>`<code>${esc(c)}</code>`).join(' &nbsp; ')}</div>`:'';
 const dev=sessions.map(s=>`<div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)"><span>${esc((s.ua||'Unknown device').slice(0,70))}${s.id===cur?' <span class="pill paid">This device</span>':''}<br><small style="color:var(--soft)">Signed in ${fd(s.created)}</small></span></div>`).join('');
 const au=audit.length?audit.slice(0,30).map(a=>`<div style="padding:7px 0;border-top:1px solid var(--line)"><b style="font-weight:500">${esc(a.what)}</b><br><small style="color:var(--soft)">${esc(a.who)} · ${fd(a.created)}</small></div>`).join(''):'<p class=fine style="text-align:left">Nothing yet.</p>';
 return `${flash?`<p class=note>${esc(flash)}</p>`:''}${rc}<h2 class=serif style="margin-top:0">Security</h2><p style="color:var(--soft);margin-top:-6px">Lock your account. Open a row to see more.</p>
<details class=grp open><summary><span class=st2>Two-step login</span>${st}</summary><div class=gbody>${two}</div></details>
<details class=grp><summary><span class=st2>Signed-in devices</span></summary><div class=gbody>${dev}<form method=post action=/dashboard/security/signout-others style="margin-top:12px"><button class="ghost mini">Sign out all other devices</button></form></div></details>
<details class=grp><summary><span class=st2>Activity log</span></summary><div class=gbody>${au}</div></details>`}
module.exports={secret,totpOk,uri,newCodes,useCode,log,panel,hotp,sha};
