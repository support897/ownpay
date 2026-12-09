// CRM screens: a rich customer page and the Emails tab. Plain words, colour for meaning, big clear buttons.
const E=require('./emailer'),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fd=t=>new Date(t).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'});
const f1=(a,v,l,c,n)=>`<form method=post action="${a}" style="display:inline-block;margin:0">${Object.entries(v).map(([k,x])=>`<input type=hidden name=${k} value="${esc(x)}">`).join('')}<button class="mini ${c||''}"${n?` onclick="return confirm('${n}')"`:''}>${l}</button></form>`;
const kc=(ic,col,v,l)=>`<div class="kc k-${col}"><span class=ico2>${ic}</span><div><b>${v}</b><span>${l}</span></div></div>`;
function customer({c,payments,subs,msgs,money,sumTxt,canM,flash,hasMail}){
 const ev=[];payments.forEach(x=>ev.push({t:x.created,col:x.status==='paid'?'green':x.status==='failed'?'red':x.status==='refunded'?'blue':'amber',h:`${money(x.amount,x.currency)} · ${esc(x.order||x.description||'payment')}`,s:x.status}));
 subs.forEach(b=>ev.push({t:b.created,col:'purple',h:`Membership ${money(b.amount,b.currency)} / ${esc(b.interval||'period')}`,s:b.status}));
 msgs.forEach(m=>ev.push({t:m.created,col:m.ok?'blue':'red',h:`Email: ${esc(m.subject)}`,s:m.ok?'sent':'not sent'+(m.err?' · '+esc(m.err):'')}));
 (c.notes||[]).forEach(n=>ev.push({t:n.at,col:'amber',h:'Note: '+esc(n.text),s:''}));
 ev.sort((a,b)=>b.t-a.t);
 const paid=payments.filter(x=>x.status==='paid'),last=paid[0],cur=(last&&last.currency)||Object.keys(c.spent||{})[0]||'USD';
 const act=subs.filter(s=>s.status==='active');
 const ini=(c.name||c.email||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase().slice(0,2);
 const lastPaid=paid.find(x=>x.status==='paid');
 return `<p style="margin:0 0 14px"><a href="/dashboard?tab=customers" style="color:var(--soft);text-decoration:none">← All customers</a></p>
<div class=prof><span class=av>${esc(ini)}</span><div style="min-width:0"><h2 class=serif style="margin:0">${esc(c.name||c.email)}</h2><div style="opacity:.8;overflow-wrap:anywhere">${esc(c.email)}${c.country?' · '+esc(c.country):''}${c.last4?' · card •••• '+esc(c.last4):''}</div></div></div>
<div class=cgrid>${kc('$','green',sumTxt(c.spent),'Total spent')}${kc('#','blue',c.orders||0,'Orders')}${kc('↻','purple',act.length,'Active memberships')}${kc('✉','amber',msgs.length,'Emails sent')}</div>
<h2 class=serif style="margin:8px 0 10px">What do you want to do?</h2>
<div class=actrow>
${canM&&lastPaid?f1('/dashboard/refund',{id:lastPaid.id,back:c.id},'Refund last payment','ghost','Refund the last payment?'):''}
${canM?act.map(s=>f1('/dashboard/cancel',{id:s.id,back:c.id},'End membership','ghost','End this membership?')).join(''):''}
</div>
<div class=row style="align-items:start;gap:18px">
<div class=panel style="padding:20px"><h3 style="margin:0 0 4px">Charge this customer</h3><p class=fine style="text-align:left;margin:0 0 10px">We make a safe pay link and email it. They pay on your branded checkout.</p>
<form method=post action="/dashboard/customer/charge"><input type=hidden name=id value="${esc(c.id)}"><div class=row><div><label>Amount</label><input name=amount inputmode=decimal placeholder="25.00" required></div><div><label>Currency</label><input name=currency value="${esc(cur)}" maxlength=3 required></div></div><label>For what</label><input name=what placeholder="Membership, order, top up" required><button class=go>Send pay link</button></form></div>
<div class=panel style="padding:20px"><h3 style="margin:0 0 4px">Send an email</h3>${hasMail?'':'<p class=fine style="text-align:left;margin:0 0 6px">Sends from Velour until you add your own sender in <a href="/dashboard?tab=emails">Emails</a>.</p>'}
<form method=post action="/dashboard/mail/send"><input type=hidden name=id value="${esc(c.id)}"><label>Subject</label><input name=subject required maxlength=150><label>Message</label><textarea class=ed name=body required maxlength=4000></textarea><button class=go>Send email</button></form></div></div>
<div class=panel style="padding:20px;margin-top:18px"><h3 style="margin:0 0 8px">Private note</h3><form method=post action="/dashboard/customer/note" style="display:flex;gap:10px;flex-wrap:wrap"><input type=hidden name=id value="${esc(c.id)}"><input name=text required maxlength=500 placeholder="Only you and your team see this" style="flex:1;min-width:200px"><button class=mini style="height:46px;margin:0">Save note</button></form></div>
<h2 class=serif style="margin:26px 0 8px">Everything that happened</h2>
${ev.length?`<div class="panel" style="padding:8px 22px"><div class=tl>${ev.map(e=>`<div class="ev k-${e.col}" style="--c:var(--c)"><b style="font-weight:500">${e.h}</b><small>${fd(e.t)}${e.s?' · '+e.s:''}</small></div>`).join('')}</div></div>`:'<div class="panel empty">Nothing yet.</div>'}`}
function emailsTab({cfg,hasKey,tpl,msgs,flash,base}){
 const P=E.PROVIDERS,sel=cfg.provider||'velour';
 const prov=Object.entries(P).map(([k,v])=>`<option value=${k}${k===sel?' selected':''}>${esc(v.label)}</option>`).join('');
 const fields=Object.entries(P).map(([k,v])=>`<div class=pf data-p=${k} style="display:${k===sel?'block':'none'}">${v.hint?`<p class=fine style="text-align:left">${esc(v.hint)}</p>`:''}${v.fields.map(([n,l])=>`<label>${esc(l)}</label><input name="${k}_${n}" ${/key|secret/.test(n)?'type=password autocomplete=off placeholder="'+(hasKey&&k===sel?'Saved. Leave empty to keep.':'')+'"':'value="'+esc(k===sel?(n==='from'?cfg.from:n==='reply'?cfg.reply:n==='domain'?cfg.domain:n==='region'?cfg.region:''):'')+'"'}>`).join('')}</div>`).join('');
 const evs=Object.entries(E.EVENTS).map(([k,d])=>{const t=tpl[k];return `<details class=panel style="padding:14px 20px;margin-bottom:10px"><summary style="cursor:pointer;display:flex;align-items:center;gap:12px;list-style:none"><span class="ico2 k-${d.color}" style="width:38px;height:38px">✉</span><b style="font-weight:500;flex:1">${esc(d.label)}</b><span class="pill ${t.on?'active':'canceled'}">${t.on?'On':'Off'}</span></summary>
<form method=post action="/dashboard/mail/template" style="margin-top:10px"><input type=hidden name=ev value="${k}"><label style="display:flex;gap:10px;align-items:center;margin:0 0 10px"><input type=checkbox name=on value=1 ${t.on?'checked':''} style="width:20px;height:20px"> Send this email automatically</label><label>Subject</label><input name=subject value="${esc(t.subject)}" maxlength=150><label>Message</label><textarea class=ed name=body maxlength=4000>${esc(t.body)}</textarea><p class=fine style="text-align:left">You can use {{name}} {{amount}} {{order}} {{store}} {{link}}</p><button class=mini style="height:44px;padding:0 24px">Save</button></form></details>`}).join('');
 const log=msgs.length?`<div class=panel><table><tr><th>When<th>To<th>Email<th>Result</tr>${msgs.map(m=>`<tr><td>${fd(m.created)}</td><td>${esc(m.to)}</td><td>${esc(m.subject)}</td><td><span class="pill ${m.ok?'paid':'failed'}">${m.ok?'Sent':'Not sent'}</span>${m.err?`<div class=fine style="text-align:left;margin:2px 0 0">${esc(m.err)}</div>`:''}</td></tr>`).join('')}</table></div>`:'<div class="panel empty">No emails sent yet.</div>';
 return `<h2 class=serif style="margin-top:0">Emails</h2><p style="color:var(--soft);margin-top:-6px">Your customers get emails from your store. You choose who sends them and what they say.</p>
<div class=panel style="padding:22px;margin-bottom:22px"><h3 style="margin:0 0 4px">1. Who sends your emails?</h3><form method=post action="/dashboard/mail/provider"><label>Email service</label><select name=provider id=ps>${prov}</select>${fields}
<div style="display:flex;gap:10px;flex-wrap:wrap"><button class=go style="width:auto;padding:0 28px;height:46px">Save sender</button></div></form>
<form method=post action="/dashboard/mail/test" style="margin-top:10px"><button class="ghost mini" style="height:44px">Send me a test email</button></form></div>
<script>(function(){var s=document.getElementById('ps');if(!s)return;s.onchange=function(){document.querySelectorAll('.pf').forEach(function(d){var on=d.getAttribute('data-p')===s.value;d.style.display=on?'block':'none';d.querySelectorAll('input').forEach(function(i){i.disabled=!on})})};s.onchange()})()</script>
<h3 style="margin:0 0 10px">2. Which emails go out by themselves?</h3>${evs}
<h3 style="margin:24px 0 10px">3. Sent emails</h3>${log}`}
module.exports={customer,emailsTab};
