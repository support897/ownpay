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
@media(prefers-reduced-motion:no-preference){.card{animation:rise .6s ease both}@keyframes rise{from{opacity:0;transform:translateY(8px)}}}
`;
const head=t=>`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(t)}</title><link rel=preconnect href=https://fonts.googleapis.com><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Inter:wght@400;500&display=swap"><style>${css}</style>`;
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
const login=(bad)=>head('Sign in')+`<div class=center><form class=card method=post action=/login><div class=brand><i></i>OwnPay</div><h1 class=serif style="font-size:30px;margin-bottom:22px">Welcome back</h1>
${bad?'<div class=err>That key is not right.</div>':''}<label for=k>Admin key</label><input id=k name=key type=password autocomplete=current-password required autofocus><button>Open dashboard</button></form></div>`;
const copy=`<script>document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(b){navigator.clipboard.writeText(b.dataset.copy);const t=b.textContent;b.textContent='Copied';setTimeout(()=>b.textContent=t,1200)}})</script>`;
const kv=(v,l='Copy')=>`<div class=kv><code>${esc(v)}</code><button class=ghost type=button data-copy="${esc(v)}">${l}</button></div>`;
const dash=({tab,payments,subs,merchants,base,flash})=>{
 const paid=payments.filter(p=>p.status==='paid'),vol=paid.reduce((a,p)=>a+p.amount,0),act=subs.filter(s=>s.status==='active');
 const mrr=act.reduce((a,s)=>a+s.amount*({day:30,week:4.33,month:1,year:1/12}[s.interval]||1),0);
 const nav=[['overview','Overview'],['payments','Payments'],['subscriptions','Subscriptions'],['connect','Connect a store']].map(([k,l])=>`<a href="/dashboard?tab=${k}" class="${tab===k?'on':''}">${l}</a>`).join('');
 const prow=payments.map(x=>`<tr><td>${new Date(x.created).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'})}</td><td>${esc(x.order||'')}</td><td>${money(x.amount,x.currency)}</td><td><span class="pill ${x.status}">${x.status}</span></td><td style="text-align:right">${x.status==='paid'?`<form method=post action=/dashboard/refund style="display:inline"><input type=hidden name=id value="${x.id}"><button class="ghost mini" onclick="return confirm('Refund this payment?')">Refund</button></form>`:''}</td></tr>`).join('');
 const srow=subs.map(b=>`<tr><td>${esc(b.order||b.id)}</td><td>${money(b.amount,b.currency)} / ${esc(b.interval||'period')}</td><td><span class="pill ${b.status}">${b.status.replace('_',' ')}</span></td><td>${b.status==='canceled'?'':new Date(b.next).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium'})}</td><td>•••• ${esc(b.last4)}</td><td style="text-align:right">${b.status!=='canceled'?`<form method=post action=/dashboard/cancel style="display:inline"><input type=hidden name=id value="${b.id}"><button class="ghost mini" onclick="return confirm('Cancel this subscription?')">Cancel</button></form>`:''}</td></tr>`).join('');
 const table=(h,rows,msg)=>rows?`<div class=panel><table><tr>${h.map(x=>`<th>${x}`).join('')}</tr>${rows}</table></div>`:`<div class="panel empty">${msg}</div>`;
 let body='';
 if(tab==='payments')body=table(['When','Order','Amount','Status',''],prow,'No payments yet. They will appear here the moment a customer pays.');
 else if(tab==='subscriptions')body=table(['Order','Price','Status','Next charge','Card',''],srow,'No subscriptions yet. Mark a product as repeating and customers can subscribe.');
 else if(tab==='connect'){const m=merchants;
  body=`<p class=note>Test mode. Your keys below work for practice orders only. Real card money starts once a bank is connected.</p>
  <h2 class=serif>Your stores</h2>
  ${m.map(s=>`<div class=panel style="padding:20px 24px;margin-bottom:14px"><b>${esc(s.name)}</b><div style="color:var(--soft);font-size:12px;margin-top:10px">API key</div>${kv(s.key)}<div style="color:var(--soft);font-size:12px">Webhook secret</div>${kv(s.whsec)}</div>`).join('')||'<div class="panel empty">No stores yet. Add your first one below.</div>'}
  <form method=post action=/dashboard/store style="display:flex;gap:10px;margin-top:16px"><input name=name placeholder="Store name" required style="max-width:320px"><button class=mini style="margin:0;width:auto;padding:0 22px">Add store</button></form>
  <h2 class=serif>Connect WooCommerce</h2>
  <div class=step><em>1</em><div>Upload the <b>woocommerce-plugin</b> folder in WordPress under Plugins, then turn it on.</div></div>
  <div class=step><em>2</em><div>Open WooCommerce, Payments, OwnPay. Paste these three things.${kv(base,'Copy address')}<div style="color:var(--soft);font-size:12px">The API key and webhook secret are above.</div></div></div>
  <div class=step><em>3</em><div>Done. For repeating products, open the product and set <b>OwnPay subscription</b> to Monthly.</div></div>
  <h2 class=serif>Connect Shopify</h2><p style="color:var(--soft)">The Shopify app is built and tested but waiting on Shopify's approval. Until then, use a payment link.</p>
  <h2 class=serif>Take a payment from anywhere</h2><p style="color:var(--soft)">Send this from your own server to get a checkout link:</p>${kv(`curl -X POST ${base}/v1/sessions -H "Authorization: Bearer YOUR_API_KEY" -d '{"amount":4999,"currency":"AUD","order_id":"1001"}'`)}`;}
 else body=`<div class=stats><div class=stat><span>Taken (test)</span><b class=serif>${money(vol,(paid[0]||{currency:'AUD'}).currency)}</b></div><div class=stat><span>Payments</span><b class=serif>${paid.length}</b></div><div class=stat><span>Active subscriptions</span><b class=serif>${act.length}</b></div><div class=stat><span>Monthly repeating</span><b class=serif>${money(Math.round(mrr),'AUD')}</b></div></div>
  <h2 class=serif style="margin-top:0">Latest payments</h2>${table(['When','Order','Amount','Status',''],prow.split('</tr>').slice(0,5).join('</tr>')+(prow?'</tr>':''),'Nothing yet. Connect a store to start.')}`;
 return head('Dashboard')+`<div class=app><div class=top><div class=brand><i></i>OwnPay</div><a href=/logout style="font-size:13px;color:var(--soft)">Sign out</a></div>${flash?`<p class=note>${esc(flash)}</p>`:''}<div class=tabs>${nav}</div>${body}</div>${copy}`;};
const home=()=>head('OwnPay')+`<div class=center><div class=card style="text-align:center"><div class=brand style="justify-content:center"><i></i>OwnPay</div><h1 class=serif style="font-size:32px;margin:14px 0 6px">Your payments, in one calm place</h1><p class=fine>The gateway is running in test mode.</p><a class=btn href=/dashboard>Open dashboard</a></div></div>`;
module.exports={checkout,done,login,dash,home,esc};
