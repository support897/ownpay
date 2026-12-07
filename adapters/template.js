// Copy to adapters/<bank>.js, fill in from the bank's docs once they give you keys, then add it to adapters/index.js.
// Every function gets cfg = the account's own saved keys. The bank's hosted page should take the card.
module.exports={
 name:'template',label:'Template bank',
 // One click: check the key works, make the webhook if the bank allows it. Return {whsec, mode:'test'|'live'}
 async connect(cfg,webhookUrl){throw new Error('not implemented')},
 // Create the bank's hosted checkout. x = {id,amount (minor units),currency,order,email,mode:'payment'|'subscription',interval,return_url}. Return {id,url}.
 async checkout(cfg,x,merchantName,siteUrl){throw new Error('not implemented')},
 async refund(cfg,ref){throw new Error('not implemented')},
 async cancelSub(cfg,bankSubId){throw new Error('not implemented')},
 // Check the webhook signature, return ONE event or {bad:true}:
 //  {id,type:'paid',pay_id,pi,sub?,name?,country?} {type:'failed',pay_id} {type:'renewed',sub,amount} {type:'renewal_failed',sub,amount} {type:'canceled',sub,reason} {type:'refunded',pi}
 normalize(cfg,rawBody,headers){return {bad:true}}
};
