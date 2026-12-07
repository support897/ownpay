// All screens. Calm, quiet, luxurious: mist background, deep ink, one forest accent, a thread of brass.
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const css=`
:root{--mist:#eef1ee;--paper:#fbfcfb;--ink:#18211e;--soft:#6b7772;--line:#dfe4e0;--forest:#2c4a3e;--forest2:#233c32;--brass:#b39a5e;--bad:#8a3b32;--good:#2c6a50}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:var(--mist);color:var(--ink);font:15px/1.55 Inter,-apple-system,"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.serif{font-family:"Cormorant Garamond","Iowan Old Style",Georgia,serif;font-weight:400}
a{color:var(--forest)}
:focus-visible{outline:2px solid var(--brass);outline-offset:2px}
.center{min-height:100vh;display:grid;place-items:center;padding:24px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:22px;box-shadow:0 30px 80px -40px #18211e40;padding:34px 40px;width:min(440px,100%)}
.brand{letter-spacing:.22em;text-transform:uppercase;font-size:11px;color:var(--soft)}
.brand i{display:inline-block;width:18px;height:1px;background:var(--brass);vertical-align:middle;margin-right:10px}
h1{margin:6px 0 0;font-size:24px}
.amt{font-size:64px;line-height:1;margin:18px 0 22px;letter-spacing:-.01em}
.amt sup{font-size:26px;vertical-align:top;position:relative;top:10px;color:var(--soft);margin-right:2px}
label{display:block;font-size:12px;color:var(--soft);margin:14px 0 6px}
input,select{width:100%;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff;font:inherit;color:var(--ink);transition:border-color .2s,box-shadow .2s}
input:focus{border-color:var(--forest);box-shadow:0 0 0 4px #2c4a3e14;outline:0}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
button,.btn{display:block;width:100%;text-align:center;text-decoration:none;padding:15px;margin-top:18px;border:0;border-radius:12px;background:var(--forest);color:#fff;font:500 15px Inter,system-ui,sans-serif;cursor:pointer;transition:background .2s}
button:hover,.btn:hover{background:var(--forest2)}
.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}.ghost:hover{background:#fff}
.wallet{display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px;margin-top:0;background:#fff;color:var(--soft);border:1px dashed var(--line);cursor:default}
.wallet:hover{background:#fff}
.wallet small{font-size:12px;font-weight:400}
.or{display:flex;align-items:center;gap:14px;color:var(--soft);font-size:12px;margin:20px 0 4px}.or:before,.or:after{content:"";flex:1;height:1px;background:var(--line)}
.fine{color:var(--soft);font-size:12px;text-align:center;margin-top:18px}
.lock{display:inline-block;width:8px;height:8px;border:1.5px solid var(--soft);border-radius:2px;margin-right:6px}
.seal{width:56px;height:56px;border-radius:50%;border:1px solid var(--brass);display:grid;place-items:center;margin-bottom:8px}
.seal svg{width:22px;height:22px;stroke:var(--brass);fill:none;stroke-width:1.6}
.err{background:#f6ecea;color:var(--bad);border-radius:10px;padding:10px 14px;font-size:13px;margin-bottom:6px}
/* dashboard */
.app{max-width:1040px;margin:0 auto;padding:32px 24px 80px}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:36px}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:32px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
.tabs a{padding:10px 16px;color:var(--soft);text-decoration:none;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.tabs a.on{color:var(--ink);border-color:var(--brass)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;margin-bottom:32px}
.stat{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px}
.stat b{display:block;font-size:34px;margin-top:4px}.stat span{font-size:12px;color:var(--soft)}
.panel{background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:8px 8px 4px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-weight:400;color:var(--soft);font-size:12px;text-align:left;padding:14px 16px}
td{padding:14px 16px;border-top:1px solid var(--line)}
.pill{font-size:12px;padding:3px 10px;border-radius:99px;background:#e8ede9;color:var(--soft)}
.pill.paid,.pill.active{background:#e3efe8;color:var(--good)}.pill.failed,.pill.canceled,.pill.past_due{background:#f3e6e3;color:var(--bad)}
.empty{padding:48px 24px;text-align:center;color:var(--soft)}
.mini{display:inline;width:auto;margin:0;padding:6px 12px;font-size:13px}
.step{display:grid;grid-template-columns:28px 1fr;gap:14px;margin:18px 0}
.step em{font-style:normal;width:28px;height:28px;border:1px solid var(--brass);border-radius:50%;display:grid;place-items:center;font-size:12px;color:var(--brass)}
.kv{display:flex;gap:8px;align-items:center;margin:8px 0}.kv code{flex:1;background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:12.5px;overflow:auto;white-space:nowrap}
.kv button{width:auto;margin:0;padding:10px 14px;font-size:13px}
.note{background:#f4f1e8;border:1px solid #e6dfc8;border-radius:12px;padding:12px 16px;font-size:13px;color:#6c5f3b;margin:0 0 24px}
h2{font-size:22px;margin:32px 0 12px}

.nav{display:flex;justify-content:space-between;align-items:center;max-width:1120px;margin:0 auto;padding:28px 24px}
.nav a.link{color:var(--soft);text-decoration:none;font-size:14px;margin-left:24px}.nav .btn{display:inline-block;width:auto;margin:0 0 0 24px;padding:10px 20px;font-size:14px}
.mark{display:inline-flex;align-items:center;gap:12px;font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:var(--ink);text-decoration:none}
.mark svg{width:26px;height:26px}
.hero{max-width:1120px;margin:0 auto;padding:56px 24px 96px;display:grid;grid-template-columns:1.15fr .85fr;gap:64px;align-items:center}
.hero h1{font-size:clamp(44px,6.4vw,82px);line-height:1.02;letter-spacing:-.015em;margin:0 0 24px}
.hero h1 em{font-style:italic;color:var(--forest)}
.hero p.lead{font-size:18px;color:var(--soft);max-width:30em;margin:0 0 32px}
.cta{display:flex;gap:12px;flex-wrap:wrap}.cta .btn{width:auto;margin:0;padding:15px 28px}
.demo{background:var(--paper);border:1px solid var(--line);border-radius:26px;padding:34px;box-shadow:0 40px 90px -50px #18211e66;position:relative}
.demo .amt{font-size:56px;margin:14px 0 18px}.demo .line{height:44px;border:1px solid var(--line);border-radius:12px;margin:10px 0;background:#fff;display:flex;align-items:center;padding:0 16px;color:#a2aba6;font-size:14px}
.demo .pay{height:48px;border-radius:12px;background:var(--forest);color:#fff;display:grid;place-items:center;margin-top:16px;font-weight:500;font-size:15px}
.sec{max-width:1120px;margin:0 auto;padding:72px 24px;border-top:1px solid var(--line)}
.sec h2{font-size:clamp(30px,4vw,44px);margin:0 0 14px}.sec .sub{color:var(--soft);max-width:34em;margin:0 0 40px}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px}
.tile{background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:26px}.tile h3{margin:0 0 8px;font-size:22px}.tile p{margin:0;color:var(--soft);font-size:14.5px}
.foot{max-width:1120px;margin:0 auto;padding:40px 24px 64px;color:var(--soft);font-size:13px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;border-top:1px solid var(--line)}
@media(max-width:820px){.hero{grid-template-columns:1fr;gap:40px;padding-top:24px}}
@media(prefers-reduced-motion:no-preference){.card{animation:rise .6s ease both}@keyframes rise{from{opacity:0;transform:translateY(8px)}}}
`;
const head=t=>`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(t)} · Velour</title><link rel=icon href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%232c4a3e'/%3E%3Cpath d='M9 10l7 13 7-13' fill='none' stroke='%23b39a5e' stroke-width='2'/%3E%3C/svg%3E"><link rel=preconnect href=https://fonts.googleapis.com><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Inter:wght@400;500&display=swap"><style>${css}</style>`;
const money=(a,c)=>(a/100).toLocaleString('en-AU',{style:'currency',currency:c});
const split=(a,c)=>{const s=money(a,c).replace(/^[^\d]+/,'');return `<sup>${esc(money(0,c).replace(/[\d.,\s]/g,'')||c)}</sup>${s}`};
const checkout=(x,m)=>head('Pay')+`<div class=center><form class=card method=post autocomplete=on>
<div class=brand><i></i>${esc(m.name)}</div>
<div class="amt serif">${split(x.amount,x.currency)}</div>
${x.mode==='subscription'?`<p class=fine style="margin:-14px 0 18px;text-align:left">Repeats every ${esc(x.interval||'month')}. Cancel any time.</p>`:''}
${x.status==='failed'?'<div class=err>That card was declined. Check the details or try another card.</div>':''}
<div class="wallet btn" aria-disabled=true>Apple Pay &amp; Google Pay<small>(after a bank is connected)</small></div>
<div class=or>or pay by card</div>
<label for=name>Name on card</label><input id=name name=name autocomplete=cc-name>
<label for=card>Card number</label><input id=card name=card inputmode=numeric autocomplete=cc-number placeholder="4242 4242 4242 4242" required>
<div class=row><div><label for=exp>Expiry</label><input id=exp name=exp autocomplete=cc-exp placeholder="MM / YY" required></div><div><label for=cvc>CVC</label><input id=cvc name=cvc inputmode=numeric autocomplete=cc-csc placeholder="123" required></div></div>
<button>Pay ${money(x.amount,x.currency)}</button>
<p class=fine><span class=lock></span>Test mode. Nothing is charged.</p></form></div>
<script>const c=document.getElementById('card');c.addEventListener('input',()=>{c.value=c.value.replace(/\\D/g,'').slice(0,19).replace(/(.{4})/g,'$1 ').trim()});const e=document.getElementById('exp');e.addEventListener('input',()=>{let v=e.value.replace(/\\D/g,'').slice(0,4);e.value=v.length>2?v.slice(0,2)+' / '+v.slice(2):v})</script>`;
const done=(x,m)=>head('Paid')+`<div class=center><div class=card><div class=seal><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><div class=brand><i></i>${esc(m.name)}</div>
<div class="amt serif" style="margin-bottom:12px">${split(x.amount,x.currency)}</div><h1 class=serif>Payment received</h1><p class=fine style="text-align:left">A receipt will come from the store. You can close this page.</p></div></div>`;
const copy=`<script>document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(b){navigator.clipboard.writeText(b.dataset.copy);const t=b.textContent;b.textContent='Copied';setTimeout(()=>b.textContent=t,1200)}})</script>`;
const kv=(v,l='Copy')=>`<div class=kv><code>${esc(v)}</code><button class=ghost type=button data-copy="${esc(v)}">${l}</button></div>`;

const auth=(title,sub,bad,inv,email,isUp)=>head(title)+`<div class=center><form class=card method=post action="${isUp?'/signup':'/login'}"><div class=brand><i></i>VELOUR</div><h1 class=serif style="font-size:30px;margin:6px 0 4px">${title}</h1><p class=fine style="text-align:left;margin:0 0 14px">${sub}</p>
${bad?`<div class=err>${esc(bad)}</div>`:''}<input type=hidden name=invite value="${esc(inv)}">
${isUp?`<label for=n>Your name</label><input id=n name=name autocomplete=name>${inv?'':'<label for=w>Business name</label><input id=w name=workspace placeholder="Maison Aurelle">'}`:''}
<label for=e>Email</label><input id=e name=email type=email autocomplete=email value="${esc(email)}" required ${email&&inv?'readonly':''}>
<label for=p>Password${isUp?' (10 characters or more)':''}</label><input id=p name=password type=password autocomplete="${isUp?'new-password':'current-password'}" required minlength=${isUp?10:1}>
<button>${isUp?(inv?'Join the team':'Create account'):'Sign in'}</button>
<p class=fine>${isUp?`Already have an account? <a href="/login${inv?'?invite='+esc(inv):''}">Sign in</a>`:`New here? <a href="/signup${inv?'?invite='+esc(inv):''}">Create an account</a>`}</p></form></div>`;
const login=(bad,inv='',email='')=>auth('Welcome back',inv?'Sign in to accept your invite.':'Sign in to your payments.',bad,inv,email,false);
const signup=(bad,inv='',email='')=>auth(inv?'Join your team':'Create your account',inv?'You were invited to a workspace.':'Free while in test mode. Your data stays in your own workspace.',bad,inv,email,true);
const dash=({tab,user,acct,role,canW,isOwner,accounts,payments,subs,merchants,members,invites,base,reveal,flash,inviteLink})=>{
 const paid=payments.filter(p=>p.status==='paid'),vol=paid.reduce((a,p)=>a+p.amount,0),act=subs.filter(s=>s.status==='active');
 const mrr=act.reduce((a,s)=>a+s.amount*({day:30,week:4.33,month:1,year:1/12}[s.interval]||1),0);
 const nav=[['overview','Overview'],['payments','Payments'],['subscriptions','Subscriptions'],['connect','Connect a store'],['team','Team']].map(([k,l])=>`<a href="/dashboard?tab=${k}" class="${tab===k?'on':''}">${l}</a>`).join('');
 const post=(act,fields,label,confirm)=>`<form method=post action="${act}" style="display:inline">${Object.entries(fields).map(([k,v])=>`<input type=hidden name=${k} value="${esc(v)}">`).join('')}<button class="ghost mini"${confirm?` onclick="return confirm('${confirm}')"`:''}>${label}</button></form>`;
 const prow=payments.map(x=>`<tr><td>${new Date(x.created).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'})}</td><td>${esc(x.order||'')}</td><td>${money(x.amount,x.currency)}</td><td><span class="pill ${x.status}">${x.status}</span></td><td style="text-align:right">${x.status==='paid'&&canW?post('/dashboard/refund',{id:x.id},'Refund','Refund this payment?'):''}</td></tr>`).join('');
 const srow=subs.map(b=>`<tr><td>${esc(b.order||b.id)}</td><td>${money(b.amount,b.currency)} / ${esc(b.interval||'period')}</td><td><span class="pill ${b.status}">${b.status.replace('_',' ')}</span></td><td>${b.status==='canceled'?'':new Date(b.next).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium'})}</td><td>•••• ${esc(b.last4)}</td><td style="text-align:right">${b.status!=='canceled'&&canW?post('/dashboard/cancel',{id:b.id},'Cancel','Cancel this subscription?'):''}</td></tr>`).join('');
 const table=(h,rows,msg)=>rows?`<div class=panel><table><tr>${h.map(x=>`<th>${x}`).join('')}</tr>${rows}</table></div>`:`<div class="panel empty">${msg}</div>`;
 let body='';
 if(tab==='payments')body=table(['When','Order','Amount','Status',''],prow,'No payments yet. They appear here the moment a customer pays.');
 else if(tab==='subscriptions')body=table(['Order','Price','Status','Next charge','Card',''],srow,'No subscriptions yet. Mark a product as repeating and customers can subscribe.');
 else if(tab==='team'){
  body=`<h2 class=serif style="margin-top:0">People with access</h2>`+table(['Name','Email','Role',''],members.map(m=>`<tr><td>${esc(m.name)}${m.me?' (you)':''}</td><td>${esc(m.email)}</td><td><span class=pill>${m.role}</span></td><td style="text-align:right">${isOwner&&m.role!=='owner'?post('/dashboard/member/remove',{uid:m.uid},'Remove','Remove this person?'):''}</td></tr>`).join(''),'')
  +(canW?`<h2 class=serif>Invite someone</h2><p style="color:var(--soft);margin-top:0">Admins can refund and manage stores. Viewers can only look. Everyone sees this workspace only.</p><form method=post action=/dashboard/invite style="display:flex;gap:10px;flex-wrap:wrap"><input name=email type=email placeholder="name@email.com" required style="max-width:300px"><select name=role style="max-width:140px"><option value=viewer>Viewer</option><option value=admin>Admin</option></select><button class=mini style="margin:0;width:auto;padding:0 22px">Create invite link</button></form>`:'<p class=note>Only owners and admins can invite people.</p>')
  +(invites.length?`<h2 class=serif>Waiting to join</h2>`+table(['Email','Role','Link',''],invites.map(i=>`<tr><td>${esc(i.email)}</td><td>${i.role}</td><td><button class="ghost mini" type=button data-copy="${esc(base)}/signup?invite=${i.id}">Copy link</button></td><td style="text-align:right">${canW?post('/dashboard/invite/revoke',{id:i.id},'Revoke'):''}</td></tr>`).join(''),''):'');}
 else if(tab==='connect'){
  body=`<p class=note>Test mode. Keys here work for practice orders only. Real card money starts once a bank is connected.</p>
  ${reveal?`<div class=panel style="padding:22px 24px;margin-bottom:20px;border-color:var(--brass)"><b>${esc(reveal.name)}${reveal.rolled?' (new keys)':''}</b><p style="color:var(--soft);margin:6px 0">Copy these now. For your safety they are shown only once.</p><div style="color:var(--soft);font-size:12px">API key</div>${kv(reveal.key)}<div style="color:var(--soft);font-size:12px">Webhook secret</div>${kv(reveal.whsec)}</div>`:''}
  <h2 class=serif style="margin-top:0">Your stores</h2>
  ${merchants.map(s=>`<div class=panel style="padding:16px 24px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b>${esc(s.name)}</b><div style="color:var(--soft);font-size:12px">Key starts ${esc(s.prefix)}…</div></div>${canW?post('/dashboard/roll',{id:s.id},'Make new keys','Make new keys? The old keys stop working right away.'):''}</div>`).join('')||'<div class="panel empty">No stores yet. Add your first one below.</div>'}
  ${canW?`<form method=post action=/dashboard/store style="display:flex;gap:10px;margin-top:16px"><input name=name placeholder="Store name" required style="max-width:320px"><button class=mini style="margin:0;width:auto;padding:0 22px">Add store</button></form>`:'<p class=note>Only owners and admins can add stores or see keys.</p>'}
  <h2 class=serif>Connect WooCommerce</h2>
  <div class=step><em>1</em><div>Upload the <b>woocommerce-plugin</b> folder in WordPress under Plugins, then turn it on.</div></div>
  <div class=step><em>2</em><div>Open WooCommerce, Payments, Velour. Paste your address, API key and webhook secret.${kv(base,'Copy address')}</div></div>
  <div class=step><em>3</em><div>Done. For repeating products, set <b>Velour subscription</b> to Monthly on the product.</div></div>
  <h2 class=serif>Connect Shopify</h2><p style="color:var(--soft)">The Shopify app is built and waiting on Shopify's approval. Until then, use a payment link.</p>
  <h2 class=serif>Take a payment from anywhere</h2>${kv(`curl -X POST ${base}/v1/sessions -H "Authorization: Bearer YOUR_API_KEY" -d '{"amount":4999,"currency":"AUD","order_id":"1001"}'`)}`;}
 else body=`<div class=stats><div class=stat><span>Taken (test)</span><b class=serif>${money(vol,(paid[0]||{currency:'AUD'}).currency)}</b></div><div class=stat><span>Payments</span><b class=serif>${paid.length}</b></div><div class=stat><span>Active subscriptions</span><b class=serif>${act.length}</b></div><div class=stat><span>Monthly repeating</span><b class=serif>${money(Math.round(mrr),'AUD')}</b></div></div>
  <h2 class=serif style="margin-top:0">Latest payments</h2>${table(['When','Order','Amount','Status',''],prow.split('</tr>').slice(0,5).join('</tr>')+(prow?'</tr>':''),'Nothing yet. Add a store under Connect a store to start.')}`;
 const sw=accounts.length>1?`<select onchange="location='/dashboard/switch?acct='+this.value" style="width:auto;padding:6px 10px;font-size:13px">${accounts.map(a=>`<option value="${a.id}"${a.id===acct.id?' selected':''}>${esc(a.name)}</option>`).join('')}</select>`:`<span style="font-size:13px">${esc(acct.name)}</span>`;
 return head('Dashboard')+`<div class=app><div class=top><div class=brand><i></i>VELOUR</div><div style="display:flex;gap:18px;align-items:center;color:var(--soft)">${sw}<span style="font-size:12px">${esc(user.email)} · ${role}</span><a href=/logout style="font-size:13px;color:var(--soft)">Sign out</a></div></div>${flash?`<p class=note style="word-break:break-all">${esc(flash)}</p>${inviteLink?kv(inviteLink,'Copy link'):''}`:''}<div class=tabs>${nav}</div>${body}</div>${copy}`;};
const logo="<svg viewBox='0 0 32 32'><circle cx='16' cy='16' r='15' fill='#2c4a3e'/><path d='M9 10l7 13 7-13' fill='none' stroke='#b39a5e' stroke-width='2'/></svg>";
const home=()=>head('Calm payments')+`<div class=nav><a class=mark href=/>${logo}Velour</a><div><a class=link href=#how>How it works</a><a class=link href=/login>Sign in</a><a class=btn href=/signup>Create account</a></div></div>
<section class=hero><div><div class=brand><i></i>Payments, quietly handled</div><h1 class=serif style="margin-top:18px">Take payment.<br><em>Keep the calm.</em></h1>
<p class=lead>One checkout for every store you run. See every payment, refund with a click, run subscriptions, and give your team the right amount of access.</p>
<div class=cta><a class=btn href=/signup>Create your account</a><a class="btn ghost" href=/login>Sign in</a></div><p class=fine style="text-align:left;margin-top:22px">Test mode today. No real money moves until a bank is connected.</p></div>
<div class=demo aria-hidden=true><div class=brand><i></i>Maison Aurelle</div><div class="amt serif"><sup style="font-size:22px;vertical-align:top;position:relative;top:8px;color:var(--soft)">$</sup>189.00</div><div class=line>Card number</div><div class=line style="gap:12px"><span>MM / YY</span></div><div class=pay>Pay $189.00</div></div></section>
<section class=sec id=how><h2 class=serif>Set up in three quiet steps</h2><p class=sub>No code needed for WooCommerce. Shopify follows once Shopify approves the app.</p>
<div class=grid3><div class=tile><h3 class=serif>Create an account</h3><p>Your own private workspace. Nothing is ever shared with anyone else's.</p></div><div class=tile><h3 class=serif>Add your store</h3><p>One click gives you keys. Copy them once. Make new ones any time.</p></div><div class=tile><h3 class=serif>Paste and go</h3><p>Drop the keys into the WooCommerce plugin. Orders mark themselves paid.</p></div></div></section>
<section class=sec><h2 class=serif>Everything in your hands</h2><p class=sub>Built for people who want to see and control every payment they take.</p>
<div class=grid3><div class=tile><h3 class=serif>Payments</h3><p>A clear list of every payment, with refunds in one click.</p></div><div class=tile><h3 class=serif>Subscriptions</h3><p>Customers pay again by themselves. Failed cards retry, then stop.</p></div><div class=tile><h3 class=serif>Your team</h3><p>Owners, admins and viewers. Invite by link. Remove access any time.</p></div><div class=tile><h3 class=serif>Any bank</h3><p>Velour sits in front of your bank. Plug in a different one without changing your stores.</p></div><div class=tile><h3 class=serif>Cards and wallets</h3><p>Cards, Apple Pay and Google Pay once your bank is connected.</p></div><div class=tile><h3 class=serif>Kept apart</h3><p>Every account is walled off. Tested so one never sees another.</p></div></div></section>
<div class=foot><span>Velour. Payments, quietly handled.</span><span>Test mode</span></div>`;
module.exports={checkout,done,login,signup,dash,home,esc};
