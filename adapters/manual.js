// Bank transfer / PayID / any bank, no approval and no API. The customer sees your details and a reference.
// You press "Mark paid" when the money arrives. Works with every bank in the world today.
const connect=async cfg=>{if(!cfg.c||!String(cfg.c.instructions||'').trim())throw new Error('Type the payment details customers should use (account name, number, PayID).');return {whsec:'',mode:'live'}};
async function checkout(cfg,x){if(x.mode==='subscription')throw new Error('Repeating payments need a card bank. Use a one-time price.');return {id:x.id,url:null,manual:String(cfg.c.instructions).slice(0,600)}}
module.exports={name:'manual',label:'Bank transfer',connect,checkout,refund:async()=>({manual:true}),cancelSub:async()=>{},normalize:()=>({bad:true})};
