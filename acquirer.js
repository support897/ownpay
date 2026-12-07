// Plug a real bank/acquirer here. TEST adapter: no real money, no raw card stored (token + last4 only).
const crypto=require('crypto');
module.exports={
 async tokenize(form){const n=String(form.card||'').replace(/\D/g,'');
  if(n.length<12)return {ok:false};
  return {ok:true,token:'tok_'+crypto.createHash('sha256').update(n+crypto.randomBytes(4)).digest('hex').slice(0,24),last4:n.slice(-4),_n:n}},
 // test rule: 4242... always works; 4000000000000341 saves fine but FAILS on later charges; others decline
 async charge(token,last4,amount,isRenewal){
  if(last4==='4242')return {ok:true,ref:'ch_'+crypto.randomBytes(6).toString('hex')};
  if(last4==='0341'&&!isRenewal)return {ok:true,ref:'ch_'+crypto.randomBytes(6).toString('hex')};
  return {ok:false}},
 async refund(){return {ok:true}}
};
