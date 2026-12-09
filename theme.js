// Full checkout theme: every look choice a store can make. Saved on merchant.brand. Safe: colours checked, fonts from a list, custom CSS stripped of anything that can load or run outside code.
const FONTS={Inter:'Inter',Cormorant:'Cormorant Garamond',Playfair:'Playfair Display',Lora:'Lora',Poppins:'Poppins',DM_Sans:'DM Sans',Montserrat:'Montserrat',Georgia:'Georgia',System:'system-ui'};
const hex=(v,d='')=>/^#[0-9a-f]{6}$/i.test(String(v||'').trim())?String(v).trim():d;
const t=(v,n)=>String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,n);
const SHAPES={sharp:'4px',soft:'14px',round:'26px'},WIDTHS={narrow:'400px',normal:'460px',wide:'560px'},SHADOWS={none:'none',soft:'0 18px 50px -30px rgba(0,0,0,.35)',deep:'0 40px 90px -40px rgba(0,0,0,.55)'};
const safeCss=s=>String(s||'').slice(0,3000).replace(/\\([0-9a-fA-F]{1,6})\s?/g,(m,h)=>{const c=parseInt(h,16);return c>31&&c<127?String.fromCharCode(c):''}).replace(/\\/g,'').replace(/@[a-z-]+[^;{]*;?/gi,'').replace(/<\/?style[^>]*>/gi,'').replace(/@import[^;]*;?/gi,'').replace(/url\s*\([^)]*\)/gi,'').replace(/expression\s*\(/gi,'').replace(/javascript:/gi,'').replace(/behavior\s*:/gi,'');
function clean(f,old={}){const o={...old};
 const set=(k,v)=>{if(k in f)o[k]=v};
 set('color',hex(f.color,o.color||''));set('bg',hex(f.bg,''));set('ink',hex(f.ink,''));set('cardbg',hex(f.cardbg,''));set('btntext',hex(f.btntext,''));
 set('font',FONTS[f.font]?f.font:'');set('shape',SHAPES[f.shape]?f.shape:'');set('width',WIDTHS[f.width]?f.width:'');set('shadow',SHADOWS[f.shadow]?f.shadow:'');
 set('btnstyle',['filled','outline'].includes(f.btnstyle)?f.btnstyle:'');set('align',['left','center'].includes(f.align)?f.align:'');
 if('logo' in f){const u=t(f.logo,300);o.logo=/^https:\/\//i.test(u)?u:''}
 set('logosize',Math.min(80,Math.max(16,parseInt(f.logosize)||26)));
 set('message',t(f.message,160));set('button',t(f.button,24));set('headline',t(f.headline,80));set('footer',t(f.footer,200));set('secure',t(f.secure,60));set('bullets',String(f.bullets||'').split('\n').map(x=>t(x,100)).filter(Boolean).slice(0,5));
 set('hidename',f.hidename==='1'?1:0);set('css',safeCss(f.css));
 return o}
function css(b){b=b||{};const r=[],v=[];
 if(b.color)v.push(`--forest:${b.color}`,`--forest2:${b.color}`);if(b.bg)v.push(`--mist:${b.bg}`,`--bg:${b.bg}`);if(b.ink)v.push(`--ink:${b.ink}`);if(b.cardbg)v.push(`--paper:${b.cardbg}`);
 if(v.length)r.push(`:root{${v.join(';')}}`);
 if(b.bg)r.push(`body{background:${b.bg}!important}`);
 if(b.ink)r.push(`body,.card{color:${b.ink}}`);
 const F=FONTS[b.font];if(F)r.push(`body,input,button,.serif{font-family:${F==='system-ui'||F==='Georgia'?F:`'${F}'`},system-ui,sans-serif!important}`);
 r.push(`.card{${b.cardbg?`background:${b.cardbg}!important;`:''}${SHAPES[b.shape]?`border-radius:${SHAPES[b.shape]}!important;`:''}${WIDTHS[b.width]?`max-width:${WIDTHS[b.width]}!important;`:''}${SHADOWS[b.shadow]?`box-shadow:${SHADOWS[b.shadow]}!important;`:''}${b.align==='center'?'text-align:center;':''}}`);
 if(SHAPES[b.shape])r.push(`input,.card button{border-radius:calc(${SHAPES[b.shape]} * .6)!important}`);
 if(b.btnstyle==='outline')r.push(`.card button:not(.ghost){background:transparent!important;color:var(--forest)!important;border:2px solid var(--forest)!important}`);
 else if(b.btntext)r.push(`.card button:not(.ghost){color:${b.btntext}!important}`);
 if(b.align==='center')r.push(`.card .brand,.card .fine,.card label{text-align:center!important;justify-content:center}`);
 if(b.css)r.push(safeCss(b.css));
 const fl=F&&!['system-ui','Georgia','Inter','Cormorant Garamond'].includes(F)?`<link rel=stylesheet href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(F).replace(/%20/g,'+')}:wght@400;500&display=swap">`:'';
 return fl+`<style>${r.join('\n')}</style>`}
module.exports={FONTS,SHAPES,WIDTHS,SHADOWS,clean,css,hex};
