// Copies the look of a public store page (name, logo, colour, one line of words) so checkout matches it. No AI key needed. Public https pages only.
const {hostOkDns:hostOk}=require('./adapters/custom');
const meta=(h,n)=>{const r=h.match(new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*>`,'i'));if(!r)return '';const c=r[0].match(/content=["']([^"']*)["']/i);return c?c[1].replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"'):''};
async function page(url){let u=url;for(let i=0;i<5;i++){if(!(await hostOk(u)))throw new Error('Use a public https store address, like https://yourshop.com');
 const r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(10000),headers:{'user-agent':'Mozilla/5.0 (compatible; VelourBrandCopy)','accept':'text/html'}});
 if(r.status>=300&&r.status<400&&r.headers.get('location')){u=new URL(r.headers.get('location'),u).href;continue}
 if(!r.ok)throw new Error('The store page answered '+r.status+'.');let t='';const rd=r.body.getReader(),dc=new TextDecoder();for(;;){const{done,value}=await rd.read();if(done)break;t+=dc.decode(value,{stream:true});if(t.length>1500000){rd.cancel();break}}return {html:t,url:u}}throw new Error('Too many redirects.')}
const abs=(s,b)=>{try{const x=new URL(s,b);return x.protocol==='https:'?x.href:''}catch{return ''}};
async function copy(input){let u=String(input||'').trim();if(!/^https?:\/\//i.test(u))u='https://'+u;const {html:h,url}=await page(u);
 const name=(meta(h,'og:site_name')||(h.match(/<title[^>]*>([^<]*)/i)||['',''])[1].split(/[|\u2013\u2014-]/)[0]).trim().slice(0,60);
 let color=meta(h,'theme-color');if(!/^#[0-9a-f]{6}$/i.test(color)){const m=h.match(/--color-(?:button|primary|accent|base-button|brand)[a-z-]*\s*:\s*(#[0-9a-f]{6})\b/i)||h.match(/"(?:accent|primary|button|brand)[A-Za-z_]*"\s*:\s*"(#[0-9a-f]{6})"/i);color=m?m[1]:''}
 if(/^#[0-9a-f]{3}$/i.test(color))color='#'+color.slice(1).split('').map(c=>c+c).join('');
 let logo='';const li=h.match(/<img[^>]+(?:class|id|alt|src)=["'][^"']*logo[^"']*["'][^>]*>/i);if(li){const s=li[0].match(/(?:data-src|src)=["']([^"']+)["']/i);if(s)logo=abs(s[1].startsWith('//')?'https:'+s[1]:s[1],url)}
 if(!logo){const ic=h.match(/<link[^>]+rel=["'](?:apple-touch-icon|icon|shortcut icon)["'][^>]*>/i);if(ic){const s=ic[0].match(/href=["']([^"']+)["']/i);if(s)logo=abs(s[1].startsWith('//')?'https:'+s[1]:s[1],url)}}
 if(!logo)logo=abs(meta(h,'og:image'),url);
 const message=(meta(h,'og:description')||meta(h,'description')).replace(/\s+/g,' ').trim().slice(0,160);
 return {name,color:/^#[0-9a-f]{6}$/i.test(color)?color:'',logo:logo.slice(0,300),message}}
module.exports={copy};
