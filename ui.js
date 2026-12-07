// All screens. Calm, quiet, luxurious: mist background, deep ink, one forest accent, a thread of brass.
const lib=require('./lib');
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
const money=(a,c)=>lib.fromMinor(a,c).toLocaleString('en-AU',{style:'currency',currency:c});
const split=(a,c)=>{const s=money(a,c).replace(/^[^\d]+/,'');return `<sup>${esc(money(0,c).replace(/[\d.,\s]/g,'')||c)}</sup>${s}`};
const checkout=(x,m,o={})=>head('Pay')+`<div class=center><form class=card method=post autocomplete=on>
<div class=brand><i></i>${esc(m.name)}</div>
<div class="amt serif">${split(x.amount,x.currency)}</div>
${x.tax?`<p class=fine style="margin:-14px 0 14px;text-align:left">${money(x.subtotal,x.currency)} + ${money(x.tax,x.currency)} tax (${x.tax_rate}%)</p>`:''}
${x.description?`<p class=fine style="margin:-8px 0 14px;text-align:left">${esc(x.description)}</p>`:''}
${x.mode==='subscription'?`<p class=fine style="margin:-14px 0 18px;text-align:left">Repeats every ${esc(x.interval||'month')}. Cancel any time.</p>`:''}
${o.notice?`<div class=err>${esc(o.notice)}</div>`:''}
${x.status==='failed'?'<div class=err>That card was declined. Check the details or try another card.</div>':''}
${x.practice?'<div class=note style="margin:0 0 14px">Practice payment. This store has not connected a bank yet, so nothing is charged.</div>':''}
<div class="wallet btn" aria-disabled=true>Apple Pay &amp; Google Pay<small>(shown on your bank's page once connected)</small></div>
<div class=or>or pay by card</div>
${x.email?'':'<label for=em>Email for your receipt</label><input id=em name=email type=email autocomplete=email required>'}
<label for=name>Name on card</label><input id=name name=name autocomplete=cc-name>
<label for=card>Card number</label><input id=card name=card inputmode=numeric autocomplete=cc-number placeholder="4242 4242 4242 4242" required>
<div class=row><div><label for=exp>Expiry</label><input id=exp name=exp autocomplete=cc-exp placeholder="MM / YY" required></div><div><label for=cvc>CVC</label><input id=cvc name=cvc inputmode=numeric autocomplete=cc-csc placeholder="123" required></div></div>
<button>Pay ${money(x.amount,x.currency)}</button>
<p class=fine><span class=lock></span>${x.practice?'Practice mode. Nothing is charged.':'Secure payment.'}</p></form></div>
<script>const c=document.getElementById('card');c.addEventListener('input',()=>{c.value=c.value.replace(/\\D/g,'').slice(0,19).replace(/(.{4})/g,'$1 ').trim()});const e=document.getElementById('exp');e.addEventListener('input',()=>{let v=e.value.replace(/\\D/g,'').slice(0,4);e.value=v.length>2?v.slice(0,2)+' / '+v.slice(2):v})</script>`;
const manual=(x,m)=>head('Pay')+`<div class=center><div class=card><div class=brand><i></i>${esc(m.name)}</div><div class="amt serif">${split(x.amount,x.currency)}</div>${x.tax?`<p class=fine style="margin:-14px 0 14px;text-align:left">${money(x.subtotal,x.currency)} + ${money(x.tax,x.currency)} tax</p>`:''}
<p style="margin:0 0 8px;color:var(--soft)">Pay by bank transfer using these details:</p><div class=note style="white-space:pre-wrap;margin:0 0 14px">${esc(x.manual||'')}</div><p style="margin:0 0 6px;color:var(--soft)">Use this reference so we can find your payment:</p>${kv(x.id)}<p class=fine style="text-align:left">${esc(m.name)} confirms your payment once the money arrives.</p></div></div>${copy}`;
const notice=msg=>head('Velour')+`<div class=center><div class=card><div class=brand><i></i>VELOUR</div><p style="margin:18px 0 0">${esc(msg)}</p></div></div>`;
const link=(l,m,err)=>head(l.name)+`<div class=center><form class=card method=post><div class=brand><i></i>${esc(m.name)}</div><div class="amt serif">${split(l.amount,l.currency)}</div><p class=fine style="margin:-14px 0 14px;text-align:left">${esc(l.name)}${l.interval?` · repeats every ${esc(l.interval)}`:''}</p>
${err?`<div class=err>${esc(err)}</div>`:''}<label for=e>Email for your receipt</label><input id=e name=email type=email required><label for=n>Your name</label><input id=n name=name><label for=c>Country (2 letters, for tax)</label><input id=c name=country maxlength=2 placeholder="AU" style="text-transform:uppercase"><button>Continue to pay</button><p class=fine><span class=lock></span>Secure payment.</p></form></div>`;
const done=(x,m)=>head('Paid')+`<div class=center><div class=card><div class=seal><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><div class=brand><i></i>${esc(m.name)}</div>
<div class="amt serif" style="margin-bottom:12px">${split(x.amount,x.currency)}</div><h1 class=serif>Payment received</h1><p class=fine style="text-align:left">A receipt will come from the store. You can close this page.</p></div></div>`;
const DEFAULT_BODY=require('./adapters/custom').DEFAULT_BODY;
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
const signup=(bad,inv='',email='')=>auth(inv?'Join your team':'Create your account',inv?'You were invited to a workspace.':'Free. Your data stays in your own private workspace.',bad,inv,email,true);
const dash=({tab,user,acct,role,canW,isOwner,accounts,payments,subs,merchants,members,invites,customers,links,bank,adapters,base,reveal,flash,inviteLink,customer})=>{
 const paid=payments.filter(p=>p.status==='paid'),act=subs.filter(s=>s.status==='active');
 const by={};paid.forEach(p=>by[p.currency]=(by[p.currency]||0)+p.amount);const taxBy={};paid.forEach(p=>{if(p.tax)taxBy[p.currency]=(taxBy[p.currency]||0)+p.tax});
 const sumTxt=o=>Object.entries(o).map(([c,a])=>money(a,c)).join(' · ')||'—';
 const mrr={};act.forEach(s=>mrr[s.currency]=(mrr[s.currency]||0)+Math.round(s.amount*({day:30,week:4.33,month:1,year:1/12}[s.interval]||1)));
 const nav=[['overview','Overview'],['payments','Payments'],['customers','Customers'],['subscriptions','Subscriptions'],['links','Links'],['connect','Stores'],['bank','Bank'],['team','Team']].map(([k,l])=>`<a href="/dashboard?tab=${k}" class="${tab===k?'on':''}">${l}</a>`).join('');
 const post=(a,fields,label,confirm)=>`<form method=post action="${a}" style="display:inline">${Object.entries(fields).map(([k,v])=>`<input type=hidden name=${k} value="${esc(v)}">`).join('')}<button class="ghost mini"${confirm?` onclick="return confirm('${confirm}')"`:''}>${label}</button></form>`;
 const when=t=>new Date(t).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'});
 const prow=payments.map(x=>`<tr><td>${when(x.created)}</td><td>${esc(x.order||'')}</td><td>${esc(x.email||'')}</td><td>${money(x.amount,x.currency)}${x.tax?`<div class=fine style="margin:0;text-align:left">incl. ${money(x.tax,x.currency)} tax</div>`:''}</td><td><span class="pill ${x.status}">${x.status}</span>${x.risk&&x.risk.decision!=='allow'?` <span class=pill>${esc(x.risk.decision)}</span>`:''}</td><td style="text-align:right">${x.status==='paid'&&canW?post('/dashboard/refund',{id:x.id},'Refund','Refund this payment?'):''}${x.status==='pending'&&x.bank==='manual'&&canW?post('/dashboard/payment/paid',{id:x.id},'Mark paid','Mark this as paid? Only do this once the money has arrived.'):''}</td></tr>`).join('');
 const srow=subs.map(b=>`<tr><td>${esc(b.order||b.id)}</td><td>${money(b.amount,b.currency)} / ${esc(b.interval||'period')}</td><td><span class="pill ${b.status}">${b.status.replace('_',' ')}</span></td><td>${b.status==='canceled'?'':new Date(b.next).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium'})}</td><td>•••• ${esc(b.last4)}</td><td style="text-align:right">${b.status!=='canceled'&&canW?post('/dashboard/cancel',{id:b.id},'Cancel','Cancel this subscription?'):''}</td></tr>`).join('');
 const table=(h,rows,msg)=>rows?`<div class=panel><table><tr>${h.map(x=>`<th>${x}`).join('')}</tr>${rows}</table></div>`:`<div class="panel empty">${msg}</div>`;
 const exp=t=>`<a class="ghost mini btn" style="width:auto;padding:0 18px;text-decoration:none;display:inline-flex;align-items:center" href="/dashboard/export?type=${t}">Download CSV</a>`;
 const bankLine=!bank?'No bank connected yet. Checkouts are practice only.':bank.mode==='live'?`Connected to ${esc(bank.label)}. Real payments.`:`Connected to ${esc(bank.label)} in practice mode (test keys).`;
 let body='';
 if(tab==='payments')body=`<div style="display:flex;justify-content:flex-end;margin-bottom:12px">${exp('payments')}</div>`+table(['When','Order','Customer','Amount','Status',''],prow,'No payments yet. They appear here the moment a customer pays.');
 else if(tab==='customers'){
  if(customer){const c=customer.c;body=`<p><a href="/dashboard?tab=customers" style="color:var(--soft)">← All customers</a></p><h2 class=serif style="margin-top:0">${esc(c.name||c.email)}</h2><p style="color:var(--soft)">${esc(c.email)}${c.country?' · '+esc(c.country):''}${c.last4?' · card •••• '+esc(c.last4):''}</p><div class=stats><div class=stat><span>Orders</span><b class=serif>${c.orders}</b></div><div class=stat><span>Spent</span><b class=serif style="font-size:24px">${sumTxt(c.spent)}</b></div></div>`+table(['When','Order','Amount','Status'],customer.payments.map(x=>`<tr><td>${when(x.created)}</td><td>${esc(x.order||'')}</td><td>${money(x.amount,x.currency)}</td><td><span class="pill ${x.status}">${x.status}</span></td></tr>`).join(''),'No payments.')}
  else body=`<div style="display:flex;justify-content:flex-end;margin-bottom:12px">${exp('customers')}</div>`+table(['Customer','Email','Country','Orders','Spent','Last order'],customers.map(c=>`<tr><td><a href="/dashboard/customer?id=${encodeURIComponent(c.id)}">${esc(c.name||'—')}</a></td><td>${esc(c.email)}</td><td>${esc(c.country||'')}</td><td>${c.orders}</td><td>${sumTxt(c.spent)}</td><td>${c.last_at?when(c.last_at):''}</td></tr>`).join(''),'No customers yet. They are saved automatically when someone pays with an email.')}
 else if(tab==='subscriptions')body=`<div style="display:flex;justify-content:flex-end;margin-bottom:12px">${exp('subscriptions')}</div>`+table(['Order','Price','Status','Next charge','Card',''],srow,'No subscriptions yet. Make a repeating payment link and customers can subscribe.');
 else if(tab==='links'){
  body=(canW&&merchants.length?`<h2 class=serif style="margin-top:0">New payment link</h2><p style="color:var(--soft);margin-top:0">Share it by message, email or QR. No website needed.</p><form method=post action=/dashboard/link style="display:flex;gap:10px;flex-wrap:wrap"><select name=merchant style="max-width:160px">${merchants.map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select><input name=name placeholder="What is it for?" required style="max-width:220px"><input name=amount placeholder="Price e.g. 49.00" required style="max-width:140px"><select name=currency style="max-width:110px">${lib.CURRENCIES.map(c=>`<option${c==='AUD'?' selected':''}>${c}</option>`).join('')}</select><select name=interval style="max-width:140px"><option value="">One time</option><option value=week>Weekly</option><option value=month>Monthly</option><option value=year>Yearly</option></select><button class=mini style="margin:0;width:auto;padding:0 22px">Create link</button></form>`:'<p class=note>Add a store first (Stores tab), then make links here.</p>')+
  `<h2 class=serif>Your links</h2>`+table(['Name','Price','Link','',''],links.map(l=>`<tr><td>${esc(l.name)}</td><td>${money(l.amount,l.currency)}${l.interval?' / '+esc(l.interval):''}</td><td><button class="ghost mini" type=button data-copy="${esc(base)}/l/${l.id}">Copy link</button></td><td><span class="pill ${l.active?'paid':''}">${l.active?'active':'off'}</span></td><td style="text-align:right">${canW?post('/dashboard/link/toggle',{id:l.id},l.active?'Turn off':'Turn on'):''}</td></tr>`).join(''),'No links yet.');}
 else if(tab==='bank'){
  body=`<p class=note>${bankLine}</p>`+(bank?`<div class=panel style="padding:22px 24px"><b>${esc(bank.label)}</b> <span class="pill ${bank.mode==='live'?'paid':''}">${bank.mode==='live'?'live':'practice keys'}</span><p style="color:var(--soft)">Connected ${new Date(bank.since).toLocaleDateString('en-AU',{dateStyle:'medium'})}. Your keys are saved scrambled and never shown again.</p>${isOwner?post('/dashboard/bank/disconnect',{},'Disconnect','Disconnect the bank? New checkouts become practice only.'):''}</div>`:
  `<h2 class=serif style="margin-top:0">Connect any bank</h2><p style="color:var(--soft);margin-top:0">Pick the way that fits your bank. All three work today.</p>${isOwner?(()=>{const hook=`${base}/bank/webhook/${acct.id}`,inp=(n,l,ph='',v='',x='')=>`<label>${l}</label><input name=${n} value="${esc(v)}" placeholder="${esc(ph)}" ${x}>`;return `
 <details class=panel style="padding:16px 24px;margin-bottom:12px" open><summary style="cursor:pointer;font-weight:500">Stripe, one click</summary><form method=post action=/dashboard/bank/connect><input type=hidden name=bank value=stripe><div class=step><em>1</em><div>Paste your Stripe secret key<br><input name=key type=password autocomplete=off placeholder="sk_live_…" required style="max-width:420px;margin-top:8px"></div></div><div class=step><em>2</em><div>Press connect. Velour checks the key and makes the webhook itself.<br><button style="margin-top:10px;width:auto;padding:0 30px">Connect</button></div></div></form></details>
 <details class=panel style="padding:16px 24px;margin-bottom:12px"><summary style="cursor:pointer;font-weight:500">Any bank with a web API (Adyen, Checkout.com, Worldpay, Square, local banks…)</summary><form method=post action=/dashboard/bank/connect style="margin-top:12px"><input type=hidden name=bank value=custom>
 <p class=fine style="text-align:left">Copy these from your bank's developer docs. Give your bank this webhook address: ${kv(hook,'Copy')}</p>
 ${inp('label','Name','My bank')}${inp('checkout_url','Address that creates a payment page','https://api.yourbank.com/v1/payments','','required')}
 <div class=row><div>${inp('auth_header','Key goes in header','Authorization','Authorization')}</div><div>${inp('auth_prefix','Before the key','Bearer ','Bearer ')}</div></div>
 <label>Secret key</label><input name=key type=password autocomplete=off required>
 <label>What to send (JSON). Words in double curly brackets are filled in: amount, amount_major, currency, id, email, description, return_url, cancel_url</label><textarea name=body rows=5 style="width:100%;font-family:monospace;font-size:12px;border:1px solid var(--line);border-radius:12px;padding:12px">${esc(DEFAULT_BODY)}</textarea>
 <div class=row><div>${inp('url_path','Where is the payment page address in the reply?','url','url','required')}</div><div>${inp('id_path','Where is the payment id in the reply? (optional)','id')}</div></div>
 <p class=fine style="text-align:left">When the bank tells Velour a payment happened:</p>
 <div class=row><div>${inp('sig_header','Signature header','x-signature','x-signature')}</div><div><label>Webhook secret</label><input name=whsec type=password autocomplete=off></div></div>
 <div class=row><div>${inp('event_path','Where is the event name?','type')}</div><div>${inp('pay_id_path','Where is your reference (the id you sent)?','data.reference')}</div></div>
 <div class=row><div>${inp('paid','Event names that mean paid','payment.succeeded')}</div><div>${inp('failed','Event names that mean failed','payment.failed')}</div></div>
 ${inp('refunded','Event names that mean refunded (optional)','payment.refunded')}${inp('ref_path','Where is the payment id in the event? (needed for refunds)','data.id')}
 ${inp('refund_url','Refund address (optional)','https://api.yourbank.com/v1/refunds')}
 <label>Live or practice keys?</label><select name=mode style="max-width:220px"><option value=live>Live keys</option><option value=test>Practice keys</option></select>
 <button style="margin-top:14px;width:auto;padding:0 30px">Connect</button></form></details>
 <details class=panel style="padding:16px 24px;margin-bottom:12px"><summary style="cursor:pointer;font-weight:500">Bank transfer or PayID (any bank, no approval, works now)</summary><form method=post action=/dashboard/bank/connect style="margin-top:12px"><input type=hidden name=bank value=manual>
 <p class=fine style="text-align:left">Customers see your details and a reference. You press "Mark paid" when the money arrives.</p>
 <label>Details customers should use</label><textarea name=instructions rows=4 required placeholder="Account name, BSB and number, or your PayID" style="width:100%;border:1px solid var(--line);border-radius:12px;padding:12px"></textarea><button style="margin-top:14px;width:auto;padding:0 30px">Save</button></form></details>`})():'<p class=note>Only the owner can connect a bank.</p>'}`)+
  `<p class=fine style="text-align:left">Apple Pay and Google Pay appear on your bank's secure page when your bank supports them.</p>`;}
 else if(tab==='team'){
  body=`<h2 class=serif style="margin-top:0">People with access</h2>`+table(['Name','Email','Role',''],members.map(m=>`<tr><td>${esc(m.name)}${m.me?' (you)':''}</td><td>${esc(m.email)}</td><td><span class=pill>${m.role}</span></td><td style="text-align:right">${isOwner&&m.role!=='owner'?post('/dashboard/member/remove',{uid:m.uid},'Remove','Remove this person?'):''}</td></tr>`).join(''),'')
  +(canW?`<h2 class=serif>Invite someone</h2><p style="color:var(--soft);margin-top:0">Admins can refund and manage stores. Viewers can only look. Everyone sees this workspace only.</p><form method=post action=/dashboard/invite style="display:flex;gap:10px;flex-wrap:wrap"><input name=email type=email placeholder="name@email.com" required style="max-width:300px"><select name=role style="max-width:140px"><option value=viewer>Viewer</option><option value=admin>Admin</option></select><button class=mini style="margin:0;width:auto;padding:0 22px">Create invite link</button></form>`:'<p class=note>Only owners and admins can invite people.</p>')
  +(invites.length?`<h2 class=serif>Waiting to join</h2>`+table(['Email','Role','Link',''],invites.map(i=>`<tr><td>${esc(i.email)}</td><td>${i.role}</td><td><button class="ghost mini" type=button data-copy="${esc(base)}/signup?invite=${i.id}">Copy link</button></td><td style="text-align:right">${canW?post('/dashboard/invite/revoke',{id:i.id},'Revoke'):''}</td></tr>`).join(''),''):'');}
 else if(tab==='connect'){
  const set=s=>{const t=s.tax||{},r=s.risk||{},ro=Object.entries(t.rates||{}).map(([k,v])=>k+'='+v).join(', ');return `<details class=panel style="padding:16px 24px;margin-bottom:12px"><summary style="cursor:pointer;font-weight:500">Tax and safety for ${esc(s.name)}</summary><form method=post action=/dashboard/store/settings style="margin-top:12px"><input type=hidden name=id value="${s.id}">
  <label>Tax</label><select name=tax_mode style="max-width:280px"><option value=off${!t.mode||t.mode==='off'?' selected':''}>Off</option><option value=exclusive${t.mode==='exclusive'?' selected':''}>Add tax on top of the price</option><option value=inclusive${t.mode==='inclusive'?' selected':''}>Tax is already in the price</option></select>
  <label>Your home country (2 letters)</label><input name=tax_home value="${esc(t.home||'')}" maxlength=2 placeholder="AU" style="max-width:120px">
  <label>Your own rates (optional, like <code>US-CA=7.25, DE=19</code>). ${lib.JURISDICTIONS} countries are built in.</label><input name=tax_rates value="${esc(ro)}">
  <label>Block payments above (amount, optional)</label><input name=max_amount value="${r.max_amount||''}" placeholder="e.g. 5000" style="max-width:200px">
  <label>Review payments above (amount, optional)</label><input name=review_over value="${r.review_over||''}" style="max-width:200px">
  <label>Block these countries (2 letters, spaces between)</label><input name=blocked value="${esc((r.blocked||[]).join(' '))}" placeholder="XX YY">
  <label>Most attempts per 10 minutes from one device</label><input name=velocity value="${r.velocity||6}" style="max-width:120px"><button class=mini style="width:auto;padding:0 22px">Save</button></form></details>`};
  body=`<p class=note>${bankLine}</p>
  ${reveal?`<div class=panel style="padding:22px 24px;margin-bottom:20px;border-color:var(--brass)"><b>${esc(reveal.name)}${reveal.rolled?' (new keys)':''}</b><p style="color:var(--soft);margin:6px 0">Copy these now. For your safety they are shown only once.</p><div style="color:var(--soft);font-size:12px">API key</div>${kv(reveal.key)}<div style="color:var(--soft);font-size:12px">Webhook secret</div>${kv(reveal.whsec)}</div>`:''}
  <h2 class=serif style="margin-top:0">Your stores</h2>
  ${merchants.map(s=>`<div class=panel style="padding:16px 24px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b>${esc(s.name)}</b><div style="color:var(--soft);font-size:12px">Key starts ${esc(s.prefix)}…</div></div>${canW?post('/dashboard/roll',{id:s.id},'Make new keys','Make new keys? The old keys stop working right away.'):''}</div>${canW?set(s):''}`).join('')||'<div class="panel empty">No stores yet. Add your first one below.</div>'}
  ${canW?`<form method=post action=/dashboard/store style="display:flex;gap:10px;margin-top:16px"><input name=name placeholder="Store name" required style="max-width:320px"><button class=mini style="margin:0;width:auto;padding:0 22px">Add store</button></form>`:'<p class=note>Only owners and admins can add stores or see keys.</p>'}
  <h2 class=serif>Connect WooCommerce</h2>
  <div class=step><em>1</em><div>Upload the <b>woocommerce-plugin</b> folder in WordPress under Plugins, then turn it on.</div></div>
  <div class=step><em>2</em><div>Open WooCommerce, Payments, Velour. Paste your address, API key and webhook secret.${kv(base,'Copy address')}</div></div>
  <div class=step><em>3</em><div>Done. For repeating products, set <b>Velour subscription</b> to Monthly on the product.</div></div>
  <h2 class=serif>Connect Shopify</h2><p style="color:var(--soft)">The Shopify app is built and waiting on Shopify's approval. Until then, use a payment link (Links tab).</p>
  <h2 class=serif>Any other store</h2><p style="color:var(--soft)">Use the API from any platform, or send customers a payment link.</p>${kv(`curl -X POST ${base}/v1/sessions -H "Authorization: Bearer YOUR_API_KEY" -d '{"amount":4999,"currency":"AUD","order_id":"1001","email":"a@b.com"}'`)}`;}
 else{
  const steps=[['Add a store',merchants.length>0,'connect'],['Connect your bank',!!bank,'bank'],['Take a payment or share a link',paid.length>0,'links']];
  body=`<div class=panel style="padding:22px 24px;margin-bottom:20px"><b class=serif style="font-size:22px">${steps.every(x=>x[1])?'You are live':'Get ready in 3 steps'}</b>${steps.map(([l,d,t],i)=>`<div class=step><em style="${d?'background:var(--forest);color:#fff':''}">${d?'✓':i+1}</em><div><a href="/dashboard?tab=${t}"${d?' style="color:var(--soft);text-decoration:line-through"':''}>${l}</a></div></div>`).join('')}<p class=fine style="text-align:left;margin:10px 0 0">${bankLine}</p></div>
  <div class=stats><div class=stat><span>${bank&&bank.mode==='live'?'Taken':'Taken (practice)'}</span><b class=serif style="font-size:26px">${sumTxt(by)}</b></div><div class=stat><span>Payments</span><b class=serif>${paid.length}</b></div><div class=stat><span>Customers</span><b class=serif>${customers.length}</b></div><div class=stat><span>Active subscriptions</span><b class=serif>${act.length}</b></div><div class=stat><span>Tax collected</span><b class=serif style="font-size:26px">${sumTxt(taxBy)}</b></div><div class=stat><span>Monthly repeating</span><b class=serif style="font-size:26px">${sumTxt(mrr)}</b></div></div>
  <h2 class=serif style="margin-top:0">Latest payments</h2>${table(['When','Order','Customer','Amount','Status',''],prow.split('</tr>').slice(0,5).join('</tr>')+(prow?'</tr>':''),'Nothing yet.')}`;}
 const sw=accounts.length>1?`<select onchange="location='/dashboard/switch?acct='+this.value" style="width:auto;padding:6px 10px;font-size:13px">${accounts.map(a=>`<option value="${a.id}"${a.id===acct.id?' selected':''}>${esc(a.name)}</option>`).join('')}</select>`:`<span style="font-size:13px">${esc(acct.name)}</span>`;
 return head('Dashboard')+`<div class=app><div class=top><div class=brand><i></i>VELOUR</div><div style="display:flex;gap:18px;align-items:center;color:var(--soft)">${sw}<span style="font-size:12px">${esc(user.email)} · ${role}</span><a href=/status style="font-size:13px;color:var(--soft)">What is done</a><a href=/logout style="font-size:13px;color:var(--soft)">Sign out</a></div></div>${flash?`<p class=note style="word-break:break-all">${esc(flash)}</p>${inviteLink?kv(inviteLink,'Copy link'):''}`:''}<div class=tabs>${nav}</div>${body}</div>${copy}`;};
const ROLES=[["Payment gateway", "Yes", "Hosted checkout, API, signed webhooks, refunds. Real card money once a bank is connected."], ["Payment orchestrator", "Partly", "One layer in front of your banks. Connect Stripe, any bank with an API, or transfers. One bank per account today. No automatic switching between banks yet."], ["Subscription billing", "Yes", "Repeating prices, automatic renewals, retries, then stop. Works with Stripe. Not yet through the any-bank form."], ["Payment links and checkout", "Yes", "Sell with a link, no website. Plugin for WooCommerce, API for the rest."], ["Merchant dashboard and teams", "Yes", "Payments, refunds, owner, admin and viewer roles, every account walled off."], ["Customers, tax, fraud, currencies", "Yes", "Customer list, tax for 46 countries, safety rules, 162 currencies."], ["Bank or card acquirer", "No", "Velour does not move or hold money. Your bank does."], ["Payment facilitator or wallet", "No", "No payouts, no held funds, no balance. Money goes from the customer to your bank."]];
const STAT=[["Live and working", ["Sign up, sign in, teams with owner, admin and viewer roles", "Every account walled off from every other (tested)", "Stores, API keys, new keys any time", "Checkout page, payments, refunds", "Subscriptions that charge again, with retries", "Payment links (one-time or repeating)", "Customer list, built automatically", "Tax for 46 countries, with your own rates", "Fraud rules: blocked countries, limits, card-testing blocks", "162 currencies with correct decimals", "CSV downloads", "WooCommerce plugin (tested in a real shop)", "Signed webhooks to your stores, with retries", "Connect Stripe in one click", "Connect ANY bank with a web API, from a form", "Bank transfer and PayID for any bank, no approval", "Free to use, Velour takes no fee"]], ["Needs you", ["Real card money: connect a bank (needs your ID and signature)", "Apple Pay and Google Pay: appear on your bank page once it supports them", "Shopify: built, needs your Partners login and Shopify approval", "Formal PCI certification: needs an audit, card entry on your bank page keeps you safe now"]], ["Not built yet", ["One-click connectors for each bank (the form already covers them)", "BigCommerce and PrestaShop plugins", "Smart (machine learning) fraud", "Invite and password reset emails", "Repeating payments through a custom bank connection","Smart routing and automatic switching between several banks"]]];
const status=()=>{const tot=STAT.reduce((a,g)=>a+g[1].length,0),done=STAT[0][1].length,pc=Math.round(done/tot*100);
 const ic={0:'<i style="background:#2c4a3e;color:#fff">&#10003;</i>',1:'<i style="background:#b39a5e;color:#fff">!</i>',2:'<i style="border:1.5px solid #c9d0cb;color:#9aa6a0">&middot;</i>'};
 return head('Status')+`<style>.st i{display:inline-flex;width:22px;height:22px;border-radius:50%;align-items:center;justify-content:center;font-style:normal;font-size:12px;flex:none}.st li{display:flex;gap:12px;align-items:center;padding:11px 0;border-bottom:1px solid var(--line)}.st ul{list-style:none;margin:0;padding:0}.bar{height:10px;border-radius:99px;background:var(--line);overflow:hidden}.bar b{display:block;height:100%;background:linear-gradient(90deg,#2c4a3e,#b39a5e)}</style><div class=app style="max-width:760px"><div class=top><a class=brand href=/ style="text-decoration:none"><i></i>VELOUR</a><a href=/signup class=btn style="width:auto;padding:10px 20px">Create account</a></div>
<h1 class=serif style="font-size:38px;margin:20px 0 6px">What is done</h1><p style="color:var(--soft);margin:0 0 16px">${done} of ${tot} parts are live and working. Velour is free to use.</p><div class=bar><b style="width:${pc}%"></b></div>
<h2 class=serif style="margin:30px 0 4px">What Velour is</h2><p style="color:var(--soft);margin:0 0 6px">A free payment layer you own. It sits between your stores and your bank.</p><div class=st><ul>${ROLES.map(r=>`<li style="align-items:flex-start"><span style="flex:none;width:64px;font-size:12px;letter-spacing:.04em;padding:3px 0;text-align:center;border-radius:99px;margin-top:1px;${r[1]==='Yes'?'background:#2c4a3e;color:#fff':r[1]==='Partly'?'background:#b39a5e;color:#fff':'border:1px solid #c9d0cb;color:#8a958f'}">${r[1]}</span><span><b style="font-weight:500">${esc(r[0])}</b><br><span style="color:var(--soft);font-size:14px">${esc(r[2])}</span></span></li>`).join('')}</ul></div>
<div class=st>${STAT.map((g,gi)=>`<h2 class=serif style="margin:30px 0 4px">${g[0]} <span style="font-size:14px;color:var(--soft);font-family:Inter">(${g[1].length})</span></h2><ul>${g[1].map(t=>`<li>${ic[gi]}<span>${esc(t)}</span></li>`).join('')}</ul>`).join('')}</div></div>`};
const logo="<svg viewBox='0 0 32 32'><circle cx='16' cy='16' r='15' fill='#2c4a3e'/><path d='M9 10l7 13 7-13' fill='none' stroke='#b39a5e' stroke-width='2'/></svg>";
const home=()=>head('Calm payments')+`<div class=nav><a class=mark href=/>${logo}Velour</a><div><a class=link href=#how>How it works</a><a class=link href=/status>What is done</a><a class=link href=/login>Sign in</a><a class=btn href=/signup>Create account</a></div></div>
<section class=hero><div><div class=brand><i></i>Payments, quietly handled</div><h1 class=serif style="margin-top:18px">Take payment.<br><em>Keep the calm.</em></h1>
<p class=lead>A free payment gateway, orchestrator and subscription billing in one. One checkout for every store you run. See every payment, refund with a click, run subscriptions, and give your team the right amount of access.</p>
<div class=cta><a class=btn href=/signup>Create your account</a><a class="btn ghost" href=/login>Sign in</a></div><p class=fine style="text-align:left;margin-top:22px">Free to use. Velour takes no fee. Practice checkouts until you connect a bank.</p></div>
<div class=demo aria-hidden=true><div class=brand><i></i>Maison Aurelle</div><div class="amt serif"><sup style="font-size:22px;vertical-align:top;position:relative;top:8px;color:var(--soft)">$</sup>189.00</div><div class=line>Card number</div><div class=line style="gap:12px"><span>MM / YY</span></div><div class=pay>Pay $189.00</div></div></section>
<section class=sec id=how><h2 class=serif>Set up in three quiet steps</h2><p class=sub>No code needed for WooCommerce. Shopify follows once Shopify approves the app.</p>
<div class=grid3><div class=tile><h3 class=serif>Create an account</h3><p>Your own private workspace. Nothing is ever shared with anyone else's.</p></div><div class=tile><h3 class=serif>Add your store</h3><p>One click gives you keys. Copy them once. Make new ones any time.</p></div><div class=tile><h3 class=serif>Paste and go</h3><p>Drop the keys into the WooCommerce plugin. Orders mark themselves paid.</p></div></div></section>
<section class=sec><h2 class=serif>Everything in your hands</h2><p class=sub>Built for people who want to see and control every payment they take.</p>
<div class=grid3><div class=tile><h3 class=serif>Payments</h3><p>A clear list of every payment, with refunds in one click.</p></div><div class=tile><h3 class=serif>Subscriptions</h3><p>Customers pay again by themselves. Failed cards retry, then stop.</p></div><div class=tile><h3 class=serif>Your team</h3><p>Owners, admins and viewers. Invite by link. Remove access any time.</p></div><div class=tile><h3 class=serif>Any bank</h3><p>Stripe in one click, any bank with a web API from a simple form, or plain bank transfer and PayID. Swap banks without touching your stores. Free.</p></div><div class=tile><h3 class=serif>Cards and wallets</h3><p>Cards, Apple Pay and Google Pay once your bank is connected.</p></div><div class=tile><h3 class=serif>Tax, fraud, customers</h3><p>Tax for 46 countries, safety rules that block card testing, and a customer list that builds itself.</p></div><div class=tile><h3 class=serif>Payment links</h3><p>Sell without a website. Share a link and get paid in any of 160+ currencies.</p></div><div class=tile><h3 class=serif>Kept apart</h3><p>Every account is walled off. Tested so one never sees another.</p></div></div></section>
<div class=foot><span>Velour. Payments, quietly handled.</span><span>Free · 160+ currencies · 46 tax regions · <a href=/status>What is done</a></span></div>`;
module.exports={checkout,done,login,signup,dash,home,esc,link,notice,manual,status};
