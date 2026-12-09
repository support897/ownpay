// Setup guide: steps are worked out from the account's real data, so a step vanishes by itself once it is done.
const STEPS=[
 {id:'store',icon:'store',title:'Add your store',text:'Give your shop a name. Velour makes private keys just for it.',tab:'connect',need:'build'},
 {id:'bank',icon:'bank',title:'Connect your bank',text:'Paste your gateway keys so real money can flow. Skip to practise first.',tab:'bank',need:'bank',optional:1},
 {id:'shop',icon:'link',title:'Connect your shop',text:'Link Shopify, WooCommerce or use a payment link. One step each.',tab:'connect',need:'build'},
 {id:'look',icon:'spark',title:'Make checkout yours',text:'Pick colours and words, or let your AI design it for you.',tab:'studio',need:'build',optional:1},
 {id:'team',icon:'team',title:'Invite your team',text:'Add an admin, finance, developer or viewer. Each sees only what they should.',tab:'team',need:'team',optional:1},
 {id:'pay',icon:'rocket',title:'Take your first payment',text:'Make a payment link, pay it yourself, and watch Home fill with real numbers.',tab:'links',need:'build'}];
function list({merchants,bank,paid,members,invites,can,setup}){
 const st=setup||{},skip=st.skipped||[];
 const done={store:merchants.length>0,bank:!!bank,shop:merchants.some(m=>m.shopify)||paid>0||merchants.some(m=>m.hasPay),look:merchants.some(m=>m.brand&&(m.brand.color||m.brand.message)||m.funnel),team:members>1||invites>0,pay:paid>0};
 const all=STEPS.filter(s=>can[s.need]).map(s=>({...s,done:!!done[s.id],skipped:skip.includes(s.id)}));
 const todo=all.filter(s=>!s.done&&!s.skipped);
 return {all,todo,cur:todo[0]||null,hidden:!!st.hidden,doneN:all.filter(s=>s.done).length};
}
module.exports={list,STEPS};
