// The banks Velour can use. To add one: copy template.js, fill it in from the bank's docs, add it here.
const all={stripe:require('./stripe')};
const soon=[['adyen','Adyen'],['checkout','Checkout.com'],['worldpay','Worldpay'],['bank','Your bank']];
module.exports={get:n=>all[n],ready:Object.values(all).map(a=>({id:a.name,label:a.label})),soon:soon.map(([id,label])=>({id,label}))};
