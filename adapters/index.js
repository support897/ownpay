// Banks Velour can use. "custom" connects ANY bank with a web API from a form; "manual" works with any bank by transfer or PayID.
// Want a one-click connector for a specific bank (like Stripe)? Copy template.js and add it here.
const all={stripe:require('./stripe'),custom:require('./custom'),nmi:require('./nmi'),tagada:require('./tagada'),manual:require('./manual'),hosted:require('./hosted'),paypal:require('./paypal')};
module.exports={get:n=>all[n],ready:Object.values(all).map(a=>({id:a.name,label:a.label})),soon:[]};
