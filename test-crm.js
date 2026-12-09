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
// theme, abandoned cart, studio
(async()=>{const T=require('./theme'),E=require('./emailer');let ok=0,bad=0;const t=(n,c)=>{c?ok++:(bad++,console.log('FAIL',n))};
 const o=T.clean({color:'#112233',font:'Lora',shape:'round',css:'a{background:url(http://x)}@import "x";</style><b>',logo:'http://x',bullets:'a\nb'},{});
 t('theme',o.color==='#112233'&&o.font==='Lora'&&!/url\(|@import|style/i.test(o.css)&&o.logo===''&&o.bullets.length===2);
 t('css out',T.css(o).includes("'Lora'")&&T.css(o).includes('border-radius:26px'));
 t('partial keeps',T.clean({message:'hi'},o).color==='#112233');
 const mem={p:[{id:'pay_1',acct:'a',status:'pending',email:'z@x.com',amount:100,currency:'USD',created:Date.now()-3*36e5}],msgs:[]};
 const st={async list(k){return k==='payment'?mem.p:[]},async put(k,o){if(k==='msg')mem.msgs.push(o)},async get(k){return k==='account'?{id:'a',name:'Shop',mailtpl:{'cart.abandoned':{on:true,delay:1}}}:null}};
 global.fetch=async()=>({ok:true,status:200,text:async()=>'ok'});
 const n=await E.sweep(st,'https://v',(a,b)=>a+b,{id:'a',name:'Shop',mailtpl:{'cart.abandoned':{on:true,delay:1}}});
 t('abandoned sent once',n===1&&mem.msgs[0]&&mem.msgs[0].event==='cart.abandoned');
 t('not twice',(await E.sweep(st,'https://v',(a,b)=>a+b,{id:'a',name:'Shop',mailtpl:{'cart.abandoned':{on:true,delay:1}}}))===0);
 const ui=require('./ui'),m={id:'m1',name:'Rose',brand:o};
 t('studio hand',ui.dash({tab:'studio',user:{name:'I',email:'i@x'},acct:{id:'a',name:'S'},role:'owner',can:{money:1,build:1},canW:true,accounts:[],payments:[],subs:[],merchants:[m],members:[],invites:[],customers:[],links:[],banks:[],routing:[],adapters:{},base:'https://v',ai:[]}).includes('Design by hand'));
 console.log('theme+email: '+ok+' passed, '+bad+' failed');process.exit(bad?1:0)})();
