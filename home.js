// Home page numbers and charts. Everything is counted from this account's own payments. Nothing is made up.
const DAY=864e5;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function stats({payments,customers,days,data,now=Date.now()}){
 const hasReal=payments.some(p=>!p.practice),mode=data==='all'?'all':data==='real'?'real':(hasReal?'real':'all');
 const src=payments.filter(p=>mode==='all'||!p.practice);
 const end=now,start=now-days*DAY,pstart=start-days*DAY;
 const inR=(t,a,b)=>t>=a&&t<b;
 const paidish=p=>p.status==='paid'||p.status==='refunded';
 const vol={};src.filter(p=>paidish(p)&&p.created>=start).forEach(p=>vol[p.currency]=(vol[p.currency]||0)+p.amount);
 const cur=Object.entries(vol).sort((a,b)=>b[1]-a[1])[0]?.[0]||(src[0]&&src[0].currency)||'AUD';
 const mine=src.filter(p=>p.currency===cur);
 const slot=(t,a)=>Math.min(days-1,Math.max(0,Math.floor((t-a)/DAY)));
 const mk=()=>Array(days).fill(0);
 const gross=mk(),pgross=mk(),refund=mk(),cnt=mk(),pcnt=mk(),cust=mk(),pcust=mk();
 mine.forEach(p=>{
  if(paidish(p)){if(inR(p.created,start,end+1)){gross[slot(p.created,start)]+=p.amount;cnt[slot(p.created,start)]++}else if(inR(p.created,pstart,start)){pgross[slot(p.created,pstart)]+=p.amount;pcnt[slot(p.created,pstart)]++}}
  if(p.status==='refunded'){const t=p.refunded_at||p.created;if(inR(t,start,end+1))refund[slot(t,start)]+=p.amount}});
 customers.forEach(c=>{const t=c.first||0;if(inR(t,start,end+1))cust[slot(t,start)]++;else if(inR(t,pstart,start))pcust[slot(t,pstart)]++});
 const sum=a=>a.reduce((x,y)=>x+y,0);
 const inRange=mine.filter(p=>p.created>=start),prevRange=mine.filter(p=>p.created>=pstart&&p.created<start);
 const n=(arr,s)=>arr.filter(p=>p.status===s).length;
 const g=sum(gross),pg=sum(pgross),rf=sum(refund),paidN=sum(cnt),pPaidN=sum(pcnt);
 const failed=n(inRange,'failed'),pending=n(inRange,'pending'),refN=n(inRange,'refunded'),paidOnly=n(inRange,'paid');
 const attempts=paidN+failed;
 const gw={};inRange.filter(paidish).forEach(p=>{const k=p.bank||'practice';gw[k]=(gw[k]||0)+p.amount});
 const cumNet=[];let run=0;for(let i=0;i<days;i++){run+=gross[i]-refund[i];cumNet.push(run)}
 return {mode,cur,days,start,gross,pgross,refund,cnt,cust,cumNet,totals:{gross:g,pgross:pg,refund:rf,net:g-rf,paidN,pPaidN,failed,pending,refN,paidOnly,rate:attempts?Math.round(paidN/attempts*100):null,avg:paidN?Math.round(g/paidN):0,newCust:sum(cust),pNewCust:sum(pcust)},gw,otherCur:Object.keys(vol).filter(c=>c!==cur),practiceN:payments.filter(p=>p.practice).length,realN:payments.filter(p=>!p.practice).length};
}
const delta=(a,b)=>b?Math.round((a-b)/b*100):(a?100:0);
function spark(a,w=120,h=34){const m=Math.max(...a,1),st=w/Math.max(a.length-1,1);const pts=a.map((v,i)=>[i*st,h-3-(v/m)*(h-8)]);
 return `<svg width=${w} height=${h} viewBox="0 0 ${w} ${h}" aria-hidden=true><polyline fill=none stroke="#b39a5e" stroke-width=1.6 stroke-linecap=round stroke-linejoin=round points="${pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')}"/></svg>`}
function area(S,money,label){const W=720,H=240,L=8,R=8,T=14,B=26,cw=W-L-R,ch=H-T-B,n=S.days,m=Math.max(...S.gross,...S.pgross,1);
 const x=i=>L+(n<=1?0:i*cw/(n-1)),y=v=>T+ch-(v/m)*ch,line=a=>a.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ');
 const d1=line(S.gross),dA=d1+` L${x(n-1).toFixed(1)} ${T+ch} L${x(0).toFixed(1)} ${T+ch}Z`;
 const fmt=t=>new Date(t).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short'});
 const tips=S.gross.map((v,i)=>`<rect x=${(x(i)-cw/n/2).toFixed(1)} y=${T} width=${(cw/n).toFixed(1)} height=${ch} fill=transparent><title>${fmt(S.start+i*DAY)}: ${esc(money(v,S.cur))}</title></rect>`).join('');
 const grid=[0,.5,1].map(f=>`<line x1=${L} x2=${W-R} y1=${(T+ch*(1-f)).toFixed(1)} y2=${(T+ch*(1-f)).toFixed(1)} stroke="#dfe4e0" stroke-dasharray="2 5"/>`).join('');
 return `<svg viewBox="0 0 ${W} ${H}" width=100% role=img aria-label="${esc(label)}" style="display:block"><defs><linearGradient id=ga x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#2c4a3e" stop-opacity=.22/><stop offset=1 stop-color="#2c4a3e" stop-opacity=0/></linearGradient></defs>${grid}<path d="${line(S.pgross)}" fill=none stroke="#b39a5e" stroke-width=1.4 stroke-dasharray="4 5" opacity=.8 />${S.totals.gross?`<path d="${dA}" fill="url(#ga)"/>`:''}<path d="${d1}" fill=none stroke="#2c4a3e" stroke-width=2.2 stroke-linejoin=round stroke-linecap=round />${tips}<text x=${L} y=${H-6} font-size=11 fill="#6b7772">${fmt(S.start)}</text><text x=${W-R} y=${H-6} font-size=11 fill="#6b7772" text-anchor=end>${fmt(S.start+(n-1)*DAY)}</text></svg>`}
function donut(parts,size=132){const tot=parts.reduce((a,p)=>a+p.v,0),r=50,c=2*Math.PI*r;let off=0;
 const arcs=tot?parts.filter(p=>p.v).map(p=>{const l=p.v/tot*c,s=`<circle r=${r} cx=66 cy=66 fill=none stroke="${p.c}" stroke-width=14 stroke-dasharray="${l.toFixed(2)} ${(c-l).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 66 66)"><title>${esc(p.l)}: ${p.v}</title></circle>`;off+=l;return s}).join(''):'';
 return `<svg viewBox="0 0 132 132" width=${size} height=${size} role=img aria-label="Payment outcomes"><circle r=${r} cx=66 cy=66 fill=none stroke="#e9eeea" stroke-width=14 />${arcs}<text x=66 y=64 text-anchor=middle font-family="Cormorant Garamond,Georgia,serif" font-size=26 fill="#18211e">${tot}</text><text x=66 y=82 text-anchor=middle font-size=10 fill="#6b7772">payments</text></svg>`}
function render({S,money,range,gwName,IC}){
 const T=S.totals,d=(a,b)=>{const v=delta(a,b);return `<em class="dl ${v<0?'dn':'up'}">${v>0?'+':''}${v}%</em>`};
 const kpi=(l,v,dl,sp)=>`<div class=stat style="display:flex;flex-direction:column;gap:2px"><span>${l}</span><b class=serif style="font-size:28px;margin-top:2px">${v}</b><div style="display:flex;justify-content:space-between;align-items:flex-end;min-height:34px">${dl||'<em class=dl>&nbsp;</em>'}${sp||''}</div></div>`;
 const rng=[7,30,90].map(k=>`<a href="/dashboard?tab=overview&range=${k}${S.mode==='all'?'&data=all':''}" class="${S.days===k?'on':''}">${k} days</a>`).join('');
 const dataSw=S.practiceN&&S.realN?`<a href="/dashboard?tab=overview&range=${S.days}&data=${S.mode==='real'?'all':'real'}" class="${S.mode==='all'?'on':''}">${S.mode==='real'?'Add practice':'Real only'}</a>`:'';
 const sparkIn=IC.ui?'':'';
 const parts=[{l:'Paid',v:T.paidOnly,c:'#2c4a3e'},{l:'Refunded',v:T.refN,c:'#b39a5e'},{l:'Failed',v:T.failed,c:'#8a3b32'},{l:'Waiting',v:T.pending,c:'#c9d2cc'}];
 const gwT=Object.values(S.gw).reduce((a,b)=>a+b,0),gwRows=Object.entries(S.gw).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><span style="display:flex;gap:8px;align-items:center">${gwName(k)}</span><b style="font-weight:500">${esc(money(v,S.cur))}</b></div><div style="height:6px;border-radius:9px;background:#e9eeea;margin-top:6px"><div style="height:6px;border-radius:9px;background:#2c4a3e;width:${Math.max(3,Math.round(v/gwT*100))}%"></div></div></div>`).join('');
 const inOut=(l,v,c,pct)=>`<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${l}</span><b style="font-weight:500">${esc(money(v,S.cur))}</b></div><div style="height:8px;border-radius:9px;background:#e9eeea;margin-top:6px"><div style="height:8px;border-radius:9px;background:${c};width:${pct}%"></div></div></div>`;
 const mx=Math.max(T.gross,1);
 return `<style>.dl{font-style:normal;font-size:12px;color:var(--soft)}.dl.up{color:var(--good)}.dl.dn{color:var(--bad)}.g2{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px;margin-bottom:16px}.g3{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin-bottom:28px}.card2{background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:22px}.card2 h3{margin:0 0 2px;font-weight:400;font-size:22px}.hero{font-size:44px;line-height:1.1;margin:4px 0 2px}.lg{display:flex;gap:14px;font-size:12px;color:var(--soft);margin-top:8px}.lg i{display:inline-block;width:18px;height:0;border-top:2px solid #2c4a3e;vertical-align:middle;margin-right:6px}.lg i.p{border-top:2px dashed #b39a5e}@media(max-width:820px){.g2{grid-template-columns:1fr}.hero{font-size:36px}}</style>
 <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px"><div class=pills style="margin:0">${rng}${dataSw}</div><span class=fine style="margin:0;text-align:right">${S.mode==='all'&&S.practiceN?`Includes ${S.practiceN} practice payment${S.practiceN>1?'s':''} (no real money).`:'Real payments only.'}${S.otherCur.length?` Other currencies are in the Payments list.`:''}</span></div>
 <div class=g2><div class=card2><span style="font-size:12px;color:var(--soft)">Gross volume · last ${S.days} days</span><div class="hero serif">${esc(money(T.gross,S.cur))}</div><div>${d(T.gross,T.pgross)} <span class=fine style="margin:0">vs the ${S.days} days before (${esc(money(T.pgross,S.cur))})</span></div><div style="margin-top:14px">${area(S,money,'Gross volume by day')}</div><div class=lg><span><i></i>This period</span><span><i class=p></i>Before</span></div></div>
 <div class=card2><h3 class=serif>Money in and out</h3><span class=fine style="margin:0;text-align:left">Counted from paid and refunded payments.</span>${inOut('In (paid)',T.gross,'#2c4a3e',100)}${inOut('Out (refunds)',T.refund,'#b39a5e',Math.round(T.refund/mx*100))}<div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px;display:flex;justify-content:space-between"><span>Net</span><b class=serif style="font-size:26px">${esc(money(T.net,S.cur))}</b></div><div style="margin-top:6px">${spark(S.cumNet,260,40)}</div><span class=fine style="margin:0;text-align:left">Net money kept, adding up day by day.</span></div></div>
 <div class=stats style="grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))">${kpi('Successful payments',T.paidN,d(T.paidN,T.pPaidN),spark(S.cnt))}${kpi('Refunds',esc(money(T.refund,S.cur)),`<em class=dl>${T.refN} refunded</em>`,spark(S.refund))}${kpi('Average order',esc(money(T.avg,S.cur)),'',spark(S.gross.map((v,i)=>S.cnt[i]?v/S.cnt[i]:0)))}${kpi('Success rate',T.rate==null?'—':T.rate+'%',`<em class=dl>${T.failed} failed</em>`,'')}${kpi('New customers',T.newCust,d(T.newCust,T.pNewCust),spark(S.cust))}</div>
 <div class=g3><div class=card2><h3 class=serif>Payment outcomes</h3><div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:10px">${donut(parts)}<div style="font-size:13px;line-height:2">${parts.map(p=>`<div><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.c};margin-right:8px"></span>${p.l} <b style="font-weight:500">${p.v}</b></div>`).join('')}</div></div></div>
 <div class=card2><h3 class=serif>Where money came from</h3>${gwRows||'<p class=fine style="text-align:left">Nothing yet in this period.</p>'}</div></div>`}
module.exports={stats,render,delta};
