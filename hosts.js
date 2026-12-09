// Hosting and code sites. Paste one token, Velour checks it, lists your projects, and adds Velour to the one you pick.
const B=process.env.HOST_BASE;
const URLS={vercel:B?B+'/vercel':'https://api.vercel.com',github:B?B+'/github':'https://api.github.com',netlify:B?B+'/netlify':'https://api.netlify.com'};
const PROVIDERS={
 vercel:{label:'Vercel',by:'Websites and apps',icon:'vercel',where:'vercel.com/account/tokens, Create Token',can:'Adds your private Velour key to the project settings.'},
 github:{label:'GitHub',by:'Code and sites',icon:'github',where:'github.com/settings/tokens, fine-grained, repo contents write',can:'Adds a ready to use Velour checkout file to the repository.'},
 netlify:{label:'Netlify',by:'Websites',icon:'netlify',where:'app.netlify.com/user/applications, Personal access tokens',can:'Connects and lists your sites. Copy your key from Stores.'}};
const hdr=(p,t)=>({authorization:(p==='github'?'Bearer ':'Bearer ')+t,'user-agent':'velour','accept':'application/json',...(p==='github'?{'x-github-api-version':'2022-11-28'}:{})});
async function api(p,t,method,path,body){const r=await fetch(URLS[p]+path,{method,headers:{...hdr(p,t),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 const j=await r.json().catch(()=>({}));if(r.status===401||r.status===403)throw new Error('That token was not accepted. Make a new one and paste it again.');if(!r.ok&&!(method==='GET'&&r.status===404))throw new Error(PROVIDERS[p].label+' had a problem ('+r.status+').');return {s:r.status,j}}
async function check(p,t){if(!PROVIDERS[p])throw new Error('Unknown service');
 if(p==='vercel'){const r=await api(p,t,'GET','/v2/user');const u=r.j.user||r.j;return {who:u.username||u.email||'account'}}
 if(p==='github'){const r=await api(p,t,'GET','/user');return {who:r.j.login||'account'}}
 const r=await api(p,t,'GET','/api/v1/user');return {who:r.j.email||r.j.full_name||'account'}}
async function projects(p,t){
 if(p==='vercel'){const r=await api(p,t,'GET','/v9/projects?limit=50');return (r.j.projects||[]).map(x=>({id:x.id,name:x.name}))}
 if(p==='github'){const r=await api(p,t,'GET','/user/repos?per_page=50&sort=pushed');return (Array.isArray(r.j)?r.j:[]).filter(x=>x.permissions?x.permissions.push!==false:true).map(x=>({id:x.full_name,name:x.full_name}))}
 const r=await api(p,t,'GET','/api/v1/sites?per_page=50');return (Array.isArray(r.j)?r.j:[]).map(x=>({id:x.id,name:x.name}))}
const helper=(base)=>`// Velour checkout helper. Add VELOUR_SECRET_KEY to your server settings (Velour put it there for you if you used Connect).
// Usage: const {url}=await pay({amount:4900,currency:'AUD',order_id:'1001',email:'a@b.com'}); then send the customer to url.
export async function pay(o){const r=await fetch('${base}/v1/sessions',{method:'POST',headers:{authorization:'Bearer '+process.env.VELOUR_SECRET_KEY,'content-type':'application/json'},body:JSON.stringify(o)});if(!r.ok)throw new Error('Velour: '+r.status);const j=await r.json();return {id:j.id,url:j.url||'${base}/pay/'+j.id}}
`;
// put Velour into one project. Returns a short plain sentence.
async function install(p,t,project,{key,base}){
 if(p==='vercel'){for(const [k,v] of [['VELOUR_SECRET_KEY',key],['VELOUR_URL',base]]){const r=await api(p,t,'POST','/v10/projects/'+encodeURIComponent(project)+'/env?upsert=true',{key:k,value:v,type:'encrypted',target:['production','preview','development']});if(r.s>=300)throw new Error('Vercel would not take the setting.')}return 'Added VELOUR_SECRET_KEY and VELOUR_URL to '+project+'. Redeploy it once to start using them.'}
 if(p==='github'){const path='/repos/'+project+'/contents/velour/pay.js',cur=await api(p,t,'GET',path);const r=await api(p,t,'PUT',path,{message:'Add Velour checkout helper',content:Buffer.from(helper(base)).toString('base64'),...(cur.j&&cur.j.sha?{sha:cur.j.sha}:{})});if(r.s>=300)throw new Error('GitHub would not take the file.');return 'Added velour/pay.js to '+project+'. Your private key was not put in the code.'}
 throw new Error('Netlify: copy your key from Stores and add it in your site settings.')}
module.exports={PROVIDERS,check,projects,install,helper};
