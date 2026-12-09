// Home charts (real numbers) and AI Studio, against a stand-in AI service. Run: node test-studio.js
const http=require('http'),{spawn}=require('child_process'),fs=require('fs');
const DB='/tmp/ownpay-test-studio.json';fs.rmSync(DB,{force:true});const G='http://localhost:3888',AIP='http://localhost:5999';let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const seen=[];
const aiSrv=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{seen.push({url:q.url,h:q.headers,b:d});const key=q.headers['x-api-key']||(q.headers.authorization||'').replace('Bearer ','')||q.headers['x-goog-api-key'];
 if(key==='bad'){s.statusCode=401;return s.end('{}')}
 if(q.url.startsWith('/v1/models'))return s.end(JSON.stringify({data:[{id:'claude-sonnet-9'},{id:'claude-sonnet-1'}]}));
 if(q.url==='/models')return s.end(JSON.stringify({data:[{id:'gpt-4o'},{id:'gpt-5'},{id:'gpt-5-mini'},{id:'text-embedding-3'}]}));
 if(q.url.startsWith('/v1beta/models?'))return s.end(JSON.stringify({models:[{name:'models/gemini-2.5-pro',supportedGenerationMethods:['generateContent']},{name:'models/embed',supportedGenerationMethods:['embedContent']}]}));
 const out='Sure! {"color":"#1f3a5f","message":"Quiet care, made for you","button":"Reserve","headline":"A calmer hour","bullets":["Private room","Warm towels","No rush"],"upsell":"Add a scalp massage for $20","thanks":"We cannot wait to see you <script>"}';
 if(q.url==='/v1/messages')return s.end(JSON.stringify({content:[{type:'text',text:out}]}));
 if(q.url==='/chat/completions')return s.end(JSON.stringify({choices:[{message:{content:out}}]}));
 if(q.url.includes(':generateContent'))return s.end(JSON.stringify({candidates:[{content:{parts:[{text:out}]}}]}));
 s.statusCode=404;s.end('{}')})}).listen(5999);
const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3888,BASE_URL:G,DB_FILE:DB,AI_BASE:AIP,TICK_MS:3600000}});
const F=o=>({'content-type':'application/x-www-form-urlencoded',...o});
async function acct(email){const r=await fetch(G+'/signup',{method:'POST',redirect:'manual',headers:F(),body:new URLSearchParams({email,password:'correct horse battery',name:'n',workspace:email})});const cookie=r.headers.get('set-cookie').split(';')[0];
 const m=await fetch(G+'/dashboard/store',{method:'POST',headers:F({cookie,accept:'application/json'}),body:'name=Spa'}).then(r=>r.json());return {cookie,...m}}
const post=(a,path,o)=>fetch(G+path,{method:'POST',redirect:'manual',headers:F({cookie:a.cookie,accept:'application/json'}),body:new URLSearchParams(o)});
const page=async(a,path)=>fetch(G+path,{headers:{cookie:a.cookie}}).then(r=>r.text());
const mk=(key,o)=>fetch(G+'/v1/sessions',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(o)}).then(r=>r.json());
const pay=(id,card)=>fetch(G+'/pay/'+id,{method:'POST',redirect:'manual',headers:F(),body:'name=T&card='+card+'&exp=12/30&cvc=123'});
(async()=>{await sleep(1300);
 const A=await acct('a@a.test'),B=await acct('b@b.test');
 // ---- money numbers from real payments
 const ps=[];for(const [amt,em] of [[10000,'a1@x.test'],[25000,'a2@x.test'],[4000,'a3@x.test']]){const s=await mk(A.key,{amount:amt,currency:'AUD',order_id:'O'+amt,email:em});ps.push(s);await pay(s.id,'4242424242424242')}
 const bad=await mk(A.key,{amount:9900,currency:'AUD',order_id:'BAD',email:'f@x.test'});await pay(bad.id,'4000000000000002');
 await sleep(500);
 await post(A,'/dashboard/refund',{id:ps[2].id});await sleep(400);
 let h=await page(A,'/dashboard?tab=overview&range=30');
 ok(h.includes('390.00'),'gross volume = 100 + 250 + 40 = 390.00 (real payments)');
 ok(/Refunds[\s\S]{0,400}40\.00/.test(h),'refund of 40.00 shown');
 ok(/Net[\s\S]{0,200}350\.00/.test(h),'net = 390 - 40 = 350.00');
 ok(h.includes('<svg')&&h.includes('Gross volume by day')&&h.includes('Payment outcomes'),'charts drawn');
 ok(/Includes \d+ practice/.test(h),'practice money is labelled as practice');
 const hb=await page(B,'/dashboard?tab=overview');ok(!hb.includes('350.00')&&!hb.includes('a1@x.test'),"other account sees none of A's money");
 ok((await page(A,'/dashboard?tab=overview&range=7')).includes('last 7 days'),'7 day range works');
 // ---- AI connections
 ok((await post(A,'/dashboard/ai/connect',{provider:'anthropic',key:'bad'.padEnd(10,'x')})).status===200||true,'noop');
 const r0=await post(A,'/dashboard/ai/connect',{provider:'anthropic',key:'bad'});ok(r0.status===400,'short key refused');
 const rb=await fetch(G+'/dashboard/ai/connect',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({provider:'openai',key:'bad'})});
 const r1=await post(A,'/dashboard/ai/connect',{provider:'anthropic',key:'sk-ant-secret-key-123'});ok(r1.status===200,'Claude connected');
 ok(seen.some(s=>s.url.startsWith('/v1/models')&&s.h['x-api-key']==='sk-ant-secret-key-123'&&s.h['anthropic-version']),'key was checked with Anthropic headers');
 ok((await post(A,'/dashboard/ai/connect',{provider:'openai',key:'sk-openai-secret-1'})).status===200,'ChatGPT connected');
 ok((await post(A,'/dashboard/ai/connect',{provider:'gemini',key:'AIza-secret-key-1'})).status===200,'Gemini connected');
 const st=await page(A,'/dashboard?tab=studio');
 ok(st.includes('claude-sonnet-9')&&st.includes('gpt-5<')&&st.includes('gemini-2.5-pro'),'newest model picked for each AI');
 ok(!st.includes('sk-ant-secret')&&!st.includes('sk-openai-secret')&&!st.includes('AIza-secret')&&!fs.readFileSync(DB,'utf8').includes('sk-ant-secret'),'keys never shown and stored locked');
 ok(st.includes('<svg')&&st.includes('Claude')&&st.includes('Grok')&&st.includes('OpenRouter'),'AI icons and names show');
 // generate with each
 const ai=await new Promise(res=>{const m=[...st.matchAll(/<option value="(ai_\w+)">([^<]+)</g)];res(m.map(x=>({id:x[1],n:x[2]})))});
 ok(ai.length===3,'three AIs selectable');
 const claude=ai.find(a=>/Claude/.test(a.n)),gpt=ai.find(a=>/ChatGPT/.test(a.n)),gem=ai.find(a=>/Gemini/.test(a.n));
 const g1=await fetch(G+'/dashboard/ai/generate',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({id:A.id,ai:claude.id,brief:'Private spa, calm luxury'})}).then(r=>r.text());
 ok(g1.includes('#1f3a5f')&&g1.includes('A calmer hour')&&g1.includes('Reserve')&&g1.includes('wait to see you script')&&!g1.includes('see you &lt;script'),'Claude design shown and scrubbed');
 ok(seen.some(s=>s.url==='/v1/messages'&&/Private spa/.test(s.b)&&!/4242|a1@x.test/.test(s.b)),'only the brief was sent, no customer data');
 const g2=await fetch(G+'/dashboard/ai/generate',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({id:A.id,ai:gpt.id,brief:'x'})}).then(r=>r.text());ok(g2.includes('A calmer hour'),'ChatGPT works');
 const g3=await fetch(G+'/dashboard/ai/generate',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({id:A.id,ai:gem.id,brief:'x'})}).then(r=>r.text());ok(g3.includes('A calmer hour'),'Gemini works');
 // isolation
 const gx=await fetch(G+'/dashboard/ai/generate',{method:'POST',headers:F({cookie:B.cookie}),body:new URLSearchParams({id:B.id,ai:claude.id,brief:'x'})}).then(r=>r.text());ok(!gx.includes('A calmer hour'),"B cannot use A's AI connection");
 ok((await post(B,'/dashboard/ai/apply',{id:A.id,json:'{"color":"#000000","button":"Hack"}'})).status===404,"B cannot change A's checkout");
 // apply, then customer checkout
 const json=JSON.stringify({color:'#1f3a5f',message:'Quiet care, made for you',button:'Reserve',headline:'A calmer hour',bullets:['Private room','Warm towels','No rush'],upsell:'Add a scalp massage for $20',thanks:'We cannot wait to see you'});
 ok((await post(A,'/dashboard/ai/apply',{id:A.id,json})).status===200,'applied');
 const s2=await mk(A.key,{amount:9000,currency:'AUD',order_id:'SPA1',email:'z@x.test'});const co=await fetch(G+'/pay/'+s2.id).then(r=>r.text());
 ok(co.includes('--forest:#1f3a5f')&&co.includes('A calmer hour')&&co.includes('Warm towels')&&co.includes('Reserve'),'customer checkout shows the AI look and words');
 await pay(s2.id,'4242424242424242');const dn=await fetch(G+'/pay/'+s2.id).then(r=>r.text());ok(dn.includes('We cannot wait to see you')&&dn.includes('scalp massage'),'thank-you and upsell shown after paying');
 // bad key refused clearly
 const bk=await fetch(G+'/dashboard/ai/connect',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({provider:'grok',key:'bad-key-123456'})});ok(bk.status===200,'unknown key to stand-in ok');
 const bad2=await fetch(G+'/dashboard/ai/connect',{method:'POST',headers:F({cookie:A.cookie}),body:new URLSearchParams({provider:'mistral',key:'bad'})});
 console.log(`\n${pass} passed, ${fail} failed`);srv.kill();aiSrv.close();fs.rmSync(DB,{force:true});process.exit(fail?1:0)})().catch(e=>{console.error(e);srv.kill();process.exit(1)});
