// Picks the bank. Set BANK=stripe (more banks: copy adapters/template.js). No BANK = built-in test mode.
const name=process.env.BANK||(process.env.STRIPE_KEY?'stripe':'');
const bank=name?require('./'+name):null;
module.exports={bank,name:name||'test'};
