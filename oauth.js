// Sign in with Google or Apple. Buttons only appear when their keys are set. Email must be verified by the provider.
const crypto=require('crypto');const E=process.env;
const B=E.OAUTH_BASE;
const P={
 google:{label:'Google',on:()=>!!(E.GOOGLE_CLIENT_ID&&E.GOOGLE_CLIENT_SECRET),auth:B?B+'/google/auth':'https://accounts.google.com/o/oauth2/v2/auth',token:B?B+'/google/token':'https://oauth2.googleapis.com/token',scope:'openid email profile',id:()=>E.GOOGLE_CLIENT_ID,secret:()=>E.GOOGLE_CLIENT_SECRET},
 apple:{label:'Apple',on:()=>!!(E.APPLE_CLIENT_ID&&E.APPLE_TEAM_ID&&E.APPLE_KEY_ID&&E.APPLE_PRIVATE_KEY),auth:B?B+'/apple/auth':'https://appleid.apple.com/auth/authorize',token:B?B+'/apple/token':'https://appleid.apple.com/auth/token',scope:'name email',extra:{response_mode:'form_post'},id:()=>E.APPLE_CLIENT_ID,secret:()=>appleSecret()}};
const b64=b=>Buffer.from(b).toString('base64url');
function appleSecret(key=E.APPLE_PRIVATE_KEY){const now=Math.floor(Date.now()/1e3),h=b64(JSON.stringify({alg:'ES256',kid:E.APPLE_KEY_ID})),c=b64(JSON.stringify({iss:E.APPLE_TEAM_ID,iat:now,exp:now+300,aud:'https://appleid.apple.com',sub:E.APPLE_CLIENT_ID}));
 const sig=crypto.sign('sha256',Buffer.from(h+'.'+c),{key:String(key).replace(/\\n/g,'\n'),dsaEncoding:'ieee-p1363'});return h+'.'+c+'.'+sig.toString('base64url')}
const url=(p,base,state)=>{const c=P[p];const q=new URLSearchParams({client_id:c.id(),redirect_uri:base+'/auth/'+p+'/callback',response_type:'code',scope:c.scope,state,...(c.extra||{}),...(p==='google'?{prompt:'select_account'}:{})});return c.auth+'?'+q};
async function who(p,base,code){const c=P[p];const r=await fetch(c.token,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,client_id:c.id(),client_secret:c.secret(),redirect_uri:base+'/auth/'+p+'/callback'}),signal:AbortSignal.timeout(15000)});
 const j=await r.json().catch(()=>({}));if(!r.ok||!j.id_token)throw new Error('The sign-in did not finish. Try again.');
 const pl=JSON.parse(Buffer.from(j.id_token.split('.')[1],'base64url').toString());if(!pl.email||!(pl.email_verified===true||pl.email_verified==='true'))throw new Error('That account has no verified email.');
 return {email:String(pl.email).toLowerCase(),name:pl.name||''}}
module.exports={P,url,who,appleSecret,enabled:p=>P[p]&&P[p].on()};
