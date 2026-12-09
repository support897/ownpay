// End to end, real HTTP, local database, stand-in email service. Run: node test-e2e.js
const http=require('http'),fs=require('fs');const DB='/tmp/velour-e2e.json';fs.rmSync(DB,{force:true});
Object.assign(process.env,{DB_FILE:DB,OPEN_SIGNUP:'1',RESEND_API_KEY:'rk',RESEND_BASE:'http://localhost:5891',BASE_URL:'http://localhost:3559',CRON_SECRET:'cs',ENC_KEY:'a'.repeat(64),TICK_MS:'3600000'});
const mails=[];let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{try{mails.push(JSON.parse(d))}catch{}s.end('{"id":"m"}')})}).listen(5891);
const {handler}=require('./app'),store=require('./store'),G='http://localhost:3559';
http.createServer(handler).listen(3559,async()=>{try{
 const F={'content-type':'application/x-www-form-urlencoded'};let ck='';
 const P=(p,o)=>fetch(G+p,{method:'POST',redirect:'manual',headers:{...F,cookie:ck},body:new URLSearchParams(o)});
 const Gt=p=>fetch(G+p,{headers:{cookie:ck},redirect:'manual'}).then(async r=>({s:r.status,t:await r.text(),loc:r.headers.get('location')}));
 const su=await P('/signup',{email:'owner@x.test',password:'correct horse battery',name:'Olive Owner',workspace:'Rose Co'});ck=su.headers.get('set-cookie').split(';')[0];ok(su.status===303,'signup');
 let d=await Gt('/dashboard?tab=overview');if(d.s===303)d=await Gt(d.loc||'/dashboard?tab=overview');ok(d.s===200&&d.t.includes('Olive Owner')&&d.t.includes('Search anything')&&d.t.includes('Velour'),'header: logo, search, name');
 await P('/dashboard/store',{name:'Rose Co'});const acct=(await store.list('account',null,5))[0],mer=(await store.list('merchant',acct.id))[0];ok(!!mer,'store created');
 // link + branded checkout
 let r=await P('/dashboard/theme-x',{});
 r=await P('/dashboard/store/theme',{id:mer.id,color:'#a33b5e',bg:'#fff5f7',font:'Playfair',shape:'round',message:'Fresh roses',headline:'Roses weekly',bullets:'Free delivery\nCancel any time',button:'Reserve',footer:'Safe and private',logo:'https://example.com/l.png',logosize:'40'});
 d=await Gt('/dashboard?tab=studio');ok(d.t.includes('Design by hand')&&d.t.includes('Fresh roses')&&d.t.includes('Choose store')&&d.t.includes('All stores'),'studio saved theme shows; store switcher in header');
 await P('/dashboard/link',{merchant:mer.id,name:'Rose box',amount:'49',currency:'USD'});const lk=(await store.list('link',acct.id))[0];ok(!!lk,'link created');
 d=await Gt('/l/'+lk.id);ok(d.s===200&&d.t.includes('#a33b5e')&&d.t.includes('Playfair')&&d.t.includes('Fresh roses')&&d.t.includes('Free delivery')&&d.t.includes('height:40px'),'link page wears the saved theme');
 // customer flow
 const cid=acct.id+':cust1';await store.put('customer',{id:cid,acct:acct.id,email:'ann@buyer.test',name:'Ann Buyer',orders:1,spent:{USD:4900},first:Date.now(),last_at:Date.now(),country:'US'});
 const pay={id:'pay_t1',acct:acct.id,merchant:mer.id,amount:4900,currency:'USD',status:'paid',email:'ann@buyer.test',created:Date.now(),practice:true,order:'1001'};await store.put('payment',pay);
 await store.put('sub',{id:'sub_t1',acct:acct.id,merchant:mer.id,email:'ann@buyer.test',amount:2000,currency:'USD',interval:'month',status:'active',next:Date.now()+2*864e5,last4:'4242',invoices:[],created:Date.now()});
 d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.s===200&&d.t.includes('Charge this customer')&&d.t.includes('Refund last payment')&&d.t.includes('End membership')&&d.t.includes('Everything that happened'),'customer page has all actions and timeline');
 r=await P('/dashboard/customer/note',{id:cid,text:'VIP buyer'});d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.t.includes('VIP buyer'),'note saved');
 await P('/dashboard/mail/send',{id:cid,subject:'Hello Ann',body:'Thanks for shopping'});ok(mails.some(m=>m.to[0]==='ann@buyer.test'&&m.subject==='Hello Ann'),'manual email sent');
 d=await Gt('/dashboard/customer?id='+encodeURIComponent(cid));ok(d.t.includes('Email: Hello Ann'),'email in timeline');
 await P('/dashboard/customer/charge',{id:cid,amount:'25',currency:'USD',what:'Top up'});ok(mails.some(m=>/payment request/i.test(m.subject)&&m.text.includes('/pay/pay_')),'charge emails a pay link');
 // email design + templates + abandoned
 await P('/dashboard/mail/design',{color:'#a33b5e',bg:'#fff5f7',card:'#ffffff',ink:'#222222',radius:'30',logo:'https://example.com/l.png',footer:'Rose Co, 1 Garden St',cta:'Pay now',font:'Georgia'});
 await P('/dashboard/mail/template',{ev:'cart.abandoned',on:'1',delay:'1',subject:'Forgot something, {{name}}?',body:'Hi {{name}}, finish here: {{link}}'});
 await P('/dashboard/mail/template',{ev:'payment.paid',on:'1',subject:'Thanks {{name}}!',body:'We got {{amount}}. {{store}}'});
 await P('/dashboard/mail/template',{ev:'subscription.upcoming',on:'1',subject:'Renewal soon',body:'Renews in 3 days. {{amount}}'});
 await store.put('payment',{id:'pay_ab1',acct:acct.id,merchant:mer.id,amount:3000,currency:'USD',status:'pending',email:'cara@buyer.test',name:'Cara',created:Date.now()-3*36e5});
 d=await Gt('/dashboard?tab=emails');ok(d.t.includes('How do your emails look')&&d.t.includes('Abandoned checkout reminder')&&d.t.includes('Pay now'),'emails tab shows design and abandoned');
 const ab=mails.find(m=>m.to[0]==='cara@buyer.test');ok(ab&&ab.subject==='Forgot something, Cara?'&&ab.html.includes('#a33b5e')&&ab.html.includes('Pay now')&&ab.html.includes('Rose Co, 1 Garden St'),'abandoned email sent, in your design');
 ok(mails.some(m=>m.to[0]==='ann@buyer.test'&&m.subject==='Renewal soon'),'renewal reminder sent');
 const n=mails.length;await Gt('/dashboard?tab=emails');ok(mails.length===n,'no repeat emails');
 // cron
 const cr=await fetch(G+'/api/cron',{headers:{authorization:'Bearer cs'}});ok(cr.status===200,'cron endpoint works');
 const bad=await fetch(G+'/api/cron');ok(bad.status===401,'cron locked without secret');
 d=await Gt('/dashboard?tab=hub');ok(!/Stripe/.test(d.t)&&d.t.includes('Name for this merchant account'),'no Stripe tile; MID name field present');
 const e0=await Gt('/dashboard?tab=overview');ok(/Example only|Real numbers appear/i.test(e0.t),'overview charts show with no data');
 // payouts
 await P('/dashboard/payouts/save',{name:'Ads',pct:'20',kind:'ads',share:'team'});await P('/dashboard/payouts/save',{name:'Tax',pct:'15',kind:'tax',share:'me'});r=await P('/dashboard/payouts/save',{name:'Too much',pct:'80',kind:'other'});
 d=await Gt('/dashboard?tab=payouts');ok(d.t.includes('Split your earnings')&&d.t.includes('>Ads<')&&d.t.includes('>Tax<')&&!d.t.includes('Too much</'),'payout buckets saved, over 100% refused');
 const fa=await store.get('account',acct.id);ok(fa.splits.length===2,'2 buckets');
 await P('/dashboard/payouts/paid',{bucket:fa.splits[0].id,period:require('./payouts').period('')});d=await Gt('/dashboard?tab=payouts');ok(d.t.includes('Paid out'),'mark paid out');
 // team member only sees shared
 const {handler:_h}=require('./app');
 // team invite email + code reset
 await P('/dashboard/invite',{email:'new@x.test',role:'viewer'});ok(mails.some(m=>m.to[0]==='new@x.test'&&m.text.includes('/signup?invite=')),'team invite emailed with join link');
 // copy my page
 const sp=http.createServer((q,s)=>s.end('<title>Rose | Home</title><meta name="theme-color" content="#d4145a"><meta name="description" content="Roses weekly"><link rel="icon" href="https://example.com/i.png">')).listen(5892);process.env.ALLOW_PRIVATE_BANK_HOSTS='1';
 await P('/dashboard/store/copy',{id:mer.id,url:'http://127.0.0.1:5892'});const m2=await store.get('merchant',mer.id);ok(m2.brand.color==='#d4145a'&&m2.brand.logo==='https://example.com/i.png','copy my page copied colour and logo');
 await P('/dashboard/store/theme/reset',{id:mer.id});ok(!(await store.get('merchant',mer.id)).brand.color,'reset works');
}catch(e){fail++;console.log('ERROR',e.stack)}
console.log(pass+' passed, '+fail+' failed');process.exit(fail?1:0)});
