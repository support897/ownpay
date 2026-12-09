// Layout polish: no cut words, one button style, colour for meaning, header with logo / search / name, and a search over every page and customer.
const B=require('./brand');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const css=`
body{overflow-wrap:break-word;word-break:normal;hyphens:none}
h1,h2,h3,th,.pill,button,.btn,.mini,.pills a,.tabs a,label,summary,.stat span{word-break:normal;overflow-wrap:normal;hyphens:none}
th,.pill,button,.btn,.mini,.pills a,.tabs a span{white-space:nowrap}
td{vertical-align:middle;word-break:normal;overflow-wrap:break-word}
td:last-child{white-space:nowrap}td:last-child form{display:inline-block;margin:2px 3px}
.mini,td button,.panel button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 16px;margin:0;border-radius:10px;font-size:13px;line-height:1}
.panel button:not(.ghost),td button:not(.ghost){background:var(--forest);color:#fff}
.ghost.mini{border:1px solid #cfd8d2;background:#fff;color:var(--ink)}.ghost.mini:hover{border-color:var(--brass);background:#fbf8ef}
button.go,.btn.go{background:linear-gradient(135deg,#2c4a3e,#1b3128);box-shadow:0 10px 22px -12px rgba(44,74,62,.8)}
.pill{display:inline-flex;align-items:center;gap:6px;font-weight:500;padding:4px 12px}
.pill:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.8}
.pill.paid,.pill.active{background:#e1f2e8;color:#1f7a4d}
.pill.pending,.pill.waiting,.pill.trialing{background:#fcf0d6;color:#8a6414}
.pill.failed,.pill.canceled,.pill.past_due{background:#f9e2df;color:#a1362b}
.pill.refunded,.pill.released{background:#e1ecf8;color:#2a5f9e}
.pill.held,.pill.disputed,.pill.escrow{background:#ece4f6;color:#6b3fa0}
.stats .stat:nth-child(4n+1){border-top:3px solid #2f8f63}.stats .stat:nth-child(4n+2){border-top:3px solid #c9a24a}.stats .stat:nth-child(4n+3){border-top:3px solid #3a74b8}.stats .stat:nth-child(4n+4){border-top:3px solid #8a5cc4}
.dtop{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:20px;align-items:center;margin-bottom:28px}
.dtop .lg{display:flex;align-items:center;gap:14px;text-decoration:none;color:var(--ink)}.dtop .lg svg{width:52px;height:52px;flex:none}
.dtop .lg b{font:500 21px "Cormorant Garamond",Georgia,serif;letter-spacing:.34em;text-transform:uppercase}
.sbox{position:relative;max-width:460px;width:100%;margin:0 auto}
.sbox input{height:46px;border-radius:99px;padding:0 70px 0 44px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' fill='none' stroke='%236b7772' stroke-width='1.8' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-3.5-3.5'/%3E%3C/svg%3E") 16px center no-repeat}
.sbox kbd{position:absolute;right:14px;top:12px;font:12px Inter,sans-serif;color:var(--soft);border:1px solid var(--line);border-radius:7px;padding:2px 7px;background:#f6f8f6}
.sres{position:absolute;left:0;right:0;top:52px;z-index:60;background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:0 30px 60px -30px rgba(24,33,30,.5);padding:8px;display:none;max-height:380px;overflow:auto}
.sres a{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:11px 14px;border-radius:12px;color:var(--ink);text-decoration:none}.sres a:hover,.sres a.on{background:#f1f5f2}.sres small{color:var(--soft);white-space:nowrap}
.who2{display:flex;align-items:center;gap:12px;justify-content:flex-end}.who2 .nm{font-weight:500;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}.who2 .st{font-size:12px;color:var(--soft);white-space:nowrap}
.who2 .tx{text-align:right;line-height:1.25}
@media(max-width:900px){.dtop{grid-template-columns:auto 1fr;grid-template-areas:"a c" "b b"}.dtop .lg{grid-area:a}.dtop .who2{grid-area:c}.dtop .sbox{grid-area:b;max-width:none}.dtop .lg b{font-size:17px}.dtop .lg svg{width:42px;height:42px}.who2 .st{display:none}}@media(max-width:480px){.who2 .tx{display:none}}
.panel form>button,.panel form>div>button,.panel form>.go{margin-top:16px}
.note{word-break:normal!important;overflow-wrap:anywhere}
.app h2{font-size:28px;line-height:1.2;margin:34px 0 12px;letter-spacing:-.005em}.app h3{font-size:19px;line-height:1.3}
svg{vertical-align:middle;flex:none}.tabs a{display:flex;align-items:center;justify-content:center}.tabs a svg{display:block}
.tile2,.gico,.ico,.ico2{display:grid;place-items:center}.tile2 svg,.gico svg,.ico svg{display:block;margin:auto}
details.grp{background:var(--paper);border:1px solid var(--line);border-radius:20px;padding:4px 22px;margin:0 0 12px;box-shadow:0 14px 34px -30px rgba(24,33,30,.5)}
details.grp>summary{list-style:none;display:flex;align-items:center;gap:14px;min-height:64px;cursor:pointer;user-select:none}
details.grp>summary::-webkit-details-marker{display:none}
details.grp>summary:after{content:"";width:9px;height:9px;border-right:2px solid var(--soft);border-bottom:2px solid var(--soft);transform:rotate(45deg);margin-left:12px;flex:none;transition:transform .2s}
details.grp[open]>summary:after{transform:rotate(-135deg)}
details.grp>summary .st2{font:500 24px "Cormorant Garamond",Georgia,serif;flex:1;line-height:1.2}
details.grp>summary .cnt{font-size:12px;color:var(--soft);background:#eef1ee;border-radius:99px;padding:3px 10px;white-space:nowrap}
details.grp[open]>summary{border-bottom:1px solid var(--line);margin-bottom:16px}
details.grp>.gbody{padding:0 0 20px}
.gbody>.panel,.inn .panel{box-shadow:none}
@media(max-width:560px){details.grp{padding:2px 16px}details.grp>summary .st2{font-size:21px}}
.hubg{grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr))!important}.hubt{align-items:center}.hubt>*:first-child{flex:none}
.gwpick button,.gwpick button *{white-space:normal!important;overflow-wrap:normal;word-break:normal}.gwpick button{height:auto!important;min-height:84px;padding:16px 18px!important;display:flex!important;align-items:center;justify-content:flex-start;line-height:1.25}.gwpick button>span:last-child{display:block;min-width:0}.gwpick b{font-size:21px}
.actrow{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.actrow form{display:inline-block;margin:0}.actrow .mini,.actrow button{height:42px;padding:0 20px}
.k-green{--c:#1f7a4d;--bg:#e1f2e8}.k-blue{--c:#2a5f9e;--bg:#e1ecf8}.k-amber{--c:#8a6414;--bg:#fcf0d6}.k-red{--c:#a1362b;--bg:#f9e2df}.k-purple{--c:#6b3fa0;--bg:#ece4f6}
.ico2{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:var(--bg);color:var(--c);font-size:20px;flex:none}
.cgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px;margin:16px 0 24px}.cgrid .kc{display:flex;gap:14px;align-items:center;background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:16px}.cgrid .kc b{display:block;font-size:22px;line-height:1.1}.cgrid .kc span{font-size:12px;color:var(--soft)}
.tl{border-left:2px solid var(--line);margin:8px 0 8px 14px;padding-left:22px}.tl .ev{position:relative;padding:10px 0}.tl .ev:before{content:"";position:absolute;left:-29px;top:16px;width:12px;height:12px;border-radius:50%;background:var(--c,#999);box-shadow:0 0 0 4px #fff}.tl .ev small{color:var(--soft);display:block}
.ed{width:100%;border:1px solid var(--line);border-radius:12px;padding:12px;font:14px Inter,sans-serif;min-height:120px}
.gact .btn,.gact button{display:inline-flex;align-items:center;justify-content:center;height:42px;min-height:42px;padding:0 24px;margin:0;width:auto;line-height:1;color:#fff}.gact .ghost,.gact button.ghost{color:var(--ink)}
`;
const COLLAPSE=`<script>document.addEventListener('DOMContentLoaded',function(){var A=document.querySelector('.app');if(!A)return;function hd(h){var p=h.parentNode;return p!==A&&[].every.call(p.children,function(c){return c===h||c.tagName==='P'})?p:h}var hs=[].slice.call(A.querySelectorAll('h2')).filter(function(h){return !h.closest('details,.panel,form,.gcard,.prof')}).map(function(h){return {h:h,e:hd(h)}}),by=[];hs.forEach(function(x){var i=by.findIndex(function(y){return y.p===x.e.parentNode});if(i<0)by.push({p:x.e.parentNode,l:[x]});else by[i].l.push(x)});by.sort(function(a,b){return b.l.length-a.l.length});if(!by.length||by[0].l.length<3)return;var es=by[0].l.map(function(x){return x.e});by[0].l.forEach(function(x,i){var h=x.h,E=x.e,d=document.createElement('details');d.className='grp';if(i===0)d.open=true;var s=document.createElement('summary'),t=document.createElement('span');t.className='st2';t.textContent=h.textContent;s.appendChild(t);var b=document.createElement('div');b.className='gbody';if(E!==h)[].slice.call(E.querySelectorAll('p')).forEach(function(q){b.appendChild(q)});var n=E.nextSibling,e;while(n&&!(n.nodeType===1&&(es.indexOf(n)>-1||n.classList.contains('tabs')||n.tagName==='SCRIPT'))){e=n.nextSibling;b.appendChild(n);n=e}E.parentNode.insertBefore(d,E);E.remove();d.appendChild(s);d.appendChild(b)})})</script>`;
const logo=B.marks.seal(B.L);
const PAGES=[['Overview','home dashboard stats volume','/dashboard?tab=overview'],['Payments','charges transactions refunds failed paid','/dashboard?tab=payments'],['Repeating payments','subscriptions memberships renew recurring','/dashboard?tab=subscriptions'],['Customers','crm people buyers contacts','/dashboard?tab=customers'],['Payouts and splits','split divide team partners advertising fees tax money share','/dashboard?tab=payouts'],['Emails','inbox messages receipts thank you templates send','/dashboard?tab=emails'],['Payment links','sell pay link qr button','/dashboard?tab=links'],['Connections','connect apps hub','/dashboard?tab=hub'],['Stores and plugins','shopify woocommerce store plugin','/dashboard?tab=connect'],['Gateways','nmi tagadapay paypal bank card processor','/dashboard?tab=bank'],['Apple Pay and Google Pay','wallets','/dashboard?tab=bank'],['AI Studio','checkout design brand logo colours copy store ai','/dashboard?tab=studio'],['Team','invite admin finance viewer roles access','/dashboard?tab=team'],['My account','profile password security name','/dashboard?tab=account'],['Setup guide','steps start help','/dashboard?tab=guide'],['Refunds','refund money back','/dashboard?tab=payments'],['Export CSV','download export report','/dashboard?tab=payments'],['Status: what is done','roadmap done','/status']];
function box(customers){const idx=PAGES.map(([t,k,u])=>({t,k,u,g:'Page'})).concat((customers||[]).slice(0,300).map(c=>({t:c.name||c.email,k:(c.email||'')+' '+(c.country||''),u:'/dashboard/customer?id='+encodeURIComponent(c.id),g:'Customer'})));
 return `<div class=sbox><input id=q type=search placeholder="Search anything: payments, customers, settings" autocomplete=off aria-label=Search><kbd>⌘ K</kbd><div class=sres id=sr></div></div><script>(function(){var I=${JSON.stringify(idx).replace(/</g,'\\u003c')},q=document.getElementById('q'),r=document.getElementById('sr'),n=-1;function show(){var v=q.value.trim().toLowerCase();if(!v){r.style.display='none';return}var m=I.filter(function(x){return (x.t+' '+x.k).toLowerCase().indexOf(v)>-1}).slice(0,8);r.innerHTML=m.length?m.map(function(x){var a=document.createElement('a');a.href=x.u;var s=document.createElement('span');s.textContent=x.t;var g=document.createElement('small');g.textContent=x.g;a.appendChild(s);a.appendChild(g);return a.outerHTML}).join(''):'<div style="padding:14px;color:#6b7772">Nothing found</div>';r.style.display='block';n=-1}q.addEventListener('input',show);q.addEventListener('keydown',function(e){var a=r.querySelectorAll('a');if(e.key==='ArrowDown'){n=Math.min(n+1,a.length-1)}else if(e.key==='ArrowUp'){n=Math.max(n-1,0)}else if(e.key==='Enter'&&a.length){location=a[Math.max(n,0)].href;return}else return;e.preventDefault();a.forEach(function(x,i){x.classList.toggle('on',i===n)})});document.addEventListener('keydown',function(e){if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();q.focus()}});document.addEventListener('click',function(e){if(!e.target.closest('.sbox'))r.style.display='none'})})()</script>`}
function header({user,acct,accounts,ini,customers}){
 const sw=accounts.length>1?`<select onchange="location='/dashboard/switch?acct='+this.value" style="width:auto;padding:6px 10px;font-size:13px">${accounts.map(a=>`<option value="${a.id}"${a.id===acct.id?' selected':''}>${esc(a.name)}</option>`).join('')}</select>`:'';
 return {sw,top:(menu)=>`<div class="top dtop"><a class=lg href="/dashboard?tab=overview">${logo}<b>Velour</b></a>${box(customers)}<div class=who2>${sw}<div class=tx><div class=nm>${esc(user.name||user.email)}</div><div class=st>${esc(acct.name)}</div></div>${menu}</div></div>${COLLAPSE}`}}
module.exports={css,header,esc};
