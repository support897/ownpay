// Checks the per-store email providers send to the right place, and the CRM screens render.
const E=require('./emailer'),lib=require('./lib');let calls=[];global.fetch=async(u,o)=>{calls.push([u,o]);return {ok:true,status:200,text:async()=>'ok'}};
const store={mem:[],async put(t,o){this.mem.push([t,o])},async get(){return null}};let ok=0,bad=0;const t=(n,c)=>{c?ok++:(bad++,console.log('FAIL',n))};
(async()=>{
 for(const [p,host] of [['resend','api.resend.com'],['sendgrid','api.sendgrid.com'],['mailgun','api.mailgun.net'],['postmark','api.postmarkapp.com'],['brevo','api.brevo.com'],['mailjet','api.mailjet.com'],['sparkpost','api.sparkpost.com']]){
  calls=[];const a={id:'a1',name:'Shop',mailcfg:lib.enc(JSON.stringify({provider:p,key:'k',secret:'s',domain:'mg.x.com',from:'hi@x.com'}))};
  const r=await E.send(store,a,{to:'bob@x.com',subject:'Hi',text:'Hello <b>',customer:'c',event:'manual'});t(p+' ok',r.ok&&calls[0]&&calls[0][0].includes(host));}
 t('bad email',!(await E.send(store,{id:'a',name:'S'},{to:'nope',subject:'x',text:'y'})).ok);
 t('logged',store.mem.filter(m=>m[0]==='msg').length>=7);
 t('fill',E.fill('Hi {{name}}',{name:'Ann'})==='Hi Ann');
 const ui=require('./ui');const base={tab:'emails',user:{name:'Ilse',email:'i@x.com'},acct:{id:'a1',name:'Shop'},role:'owner',can:{money:1},accounts:[{id:'a1',name:'Shop'}],payments:[],subs:[],merchants:[],members:[],invites:[],customers:[],links:[],banks:[],routing:[],adapters:{},base:'https://v',mailx:{cfg:{provider:'velour'},hasKey:false,tpl:Object.fromEntries(Object.keys(E.EVENTS).map(k=>[k,E.tplOf({},k)])),msgs:[]}};
 t('emails tab',ui.dash(base).includes('Who sends your emails'));
 const c={id:'a1:x',name:'Ann Lee',email:'ann@x.com',orders:1,spent:{USD:100}};
 t('customer page',ui.dash({...base,tab:'customers',customer:{c,payments:[{id:'pay_1',amount:100,currency:'USD',status:'paid',created:Date.now()}],subs:[],msgs:[]}}).includes('Charge this customer'));
 console.log(ok+' passed, '+bad+' failed');process.exit(bad?1:0)})();
