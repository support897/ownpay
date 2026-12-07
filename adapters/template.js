// Copy this file to adapters/<bankname>.js, fill in the 5 functions, then start with BANK=<bankname>.
// The bank's own hosted page should take the card, so card numbers never reach this server.
// Money moves only through the bank's API. Fill in from the bank's docs once they give you keys.
module.exports={
 name:'template',
 on:()=>true,
 // Create the bank's hosted checkout. x = {id,amount (cents),currency,order,email,mode:'payment'|'subscription',interval,return_url}
 // Return {id,url}. The buyer is sent to url.
 async checkout(x,merchantName,siteUrl){throw new Error('not implemented')},
 // Refund a finished payment. ref = the bank's payment reference you saved as pi in normalize()
 async refund(ref){throw new Error('not implemented')},
 // Stop a repeating plan at the bank (only if the bank runs renewals)
 async cancelSub(bankSubId){throw new Error('not implemented')},
 // Check the bank's webhook signature, then return ONE simple event, or {bad:true} if the signature is wrong:
 //  {id,type:'paid',pay_id,pi,sub?}  {type:'failed',pay_id}  {type:'renewed',sub,amount}
 //  {type:'renewal_failed',sub,amount}  {type:'canceled',sub,reason}  {type:'refunded',pi}   (id = unique event id)
 normalize(rawBody,headers){return {bad:true}}
};
