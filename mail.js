// Sends email through Resend (https://resend.com) when RESEND_API_KEY is set. No key: nothing is sent, and the site says so honestly.
const enabled=()=>!!process.env.RESEND_API_KEY;
const from=()=>process.env.MAIL_FROM||'Velour <no-reply@ruefly.xyz>';
async function send({to,subject,text,html}){if(!enabled())return {ok:false,skipped:true};
 try{const r=await fetch((process.env.RESEND_BASE||'https://api.resend.com')+'/emails',{method:'POST',headers:{authorization:'Bearer '+process.env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:from(),to:[to],subject,text,html}),signal:AbortSignal.timeout(15000)});return {ok:r.ok,status:r.status}}catch(e){return {ok:false,error:e.message}}}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// plain, calm, branded wrapper
const wrap=(title,body,btn)=>`<div style="background:#eef1ee;padding:32px 16px;font-family:Inter,Arial,sans-serif"><div style="max-width:460px;margin:0 auto;background:#fbfcfb;border:1px solid #dfe4e0;border-radius:18px;padding:32px"><div style="letter-spacing:.3em;font-size:11px;color:#6b7772">VELOUR</div><h1 style="font:400 28px Georgia,serif;color:#18211e;margin:14px 0 10px">${esc(title)}</h1><div style="color:#18211e;font-size:15px;line-height:1.6">${body}</div>${btn?`<p style="margin:22px 0 0"><a href="${esc(btn.url)}" style="background:#2c4a3e;color:#fff;text-decoration:none;padding:13px 24px;border-radius:12px;display:inline-block">${esc(btn.label)}</a></p>`:''}<p style="color:#6b7772;font-size:12px;margin:26px 0 0">If you did not expect this email, you can ignore it.</p></div></div>`;
module.exports={enabled,send,wrap,esc};
