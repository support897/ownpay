// Who can do what. One place. Every route and button asks this list, so a role can never do more than it says here.
const ROLES={
 owner:{label:'Owner',money:1,build:1,team:1,bank:1,grant:['admin','finance','developer','viewer'],tip:'Everything, including banks and who has access.'},
 admin:{label:'Admin',money:1,build:1,team:1,bank:0,grant:['finance','developer','viewer'],tip:'Refund, manage stores and links, invite people. Cannot touch banks.'},
 finance:{label:'Finance',money:1,build:0,team:0,bank:0,grant:[],tip:'See all money, refund, mark bank payments paid. Cannot change stores.'},
 developer:{label:'Developer',money:0,build:1,team:0,bank:0,grant:[],tip:'Stores, keys, links, Shopify, AI Studio and checkout looks. Cannot refund.'},
 viewer:{label:'Viewer',money:0,build:0,team:0,bank:0,grant:[],tip:'Look only. Cannot change or refund anything.'}};
const can=r=>ROLES[r]||{label:r,money:0,build:0,team:0,bank:0,grant:[]};
module.exports={ROLES,can,INVITABLE:['admin','finance','developer','viewer']};
