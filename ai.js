// Connect your own AI accounts (Claude, ChatGPT, Gemini and more) with your own keys. Keys are stored encrypted and never shown again.
const BASES={anthropic:'https://api.anthropic.com',openai:'https://api.openai.com/v1',gemini:'https://generativelanguage.googleapis.com',mistral:'https://api.mistral.ai/v1',grok:'https://api.x.ai/v1',deepseek:'https://api.deepseek.com',openrouter:'https://openrouter.ai/api/v1'};
const PROVIDERS={anthropic:{label:'Claude',by:'Anthropic',icon:'claude',kind:'anthropic',hint:'sk-ant-…',where:'console.anthropic.com, API keys'},
 openai:{label:'ChatGPT',by:'OpenAI',icon:'O',kind:'openai',hint:'sk-…',where:'platform.openai.com, API keys'},
 gemini:{label:'Gemini',by:'Google',icon:'gemini',kind:'gemini',hint:'AIza…',where:'aistudio.google.com, Get API key'},
 grok:{label:'Grok',by:'xAI',icon:'grok',kind:'openai',hint:'xai-…',where:'console.x.ai, API keys'},
 mistral:{label:'Mistral',by:'Mistral AI',icon:'mistral',kind:'openai',hint:'',where:'console.mistral.ai, API keys'},
 deepseek:{label:'DeepSeek',by:'DeepSeek',icon:'deepseek',kind:'openai',hint:'sk-…',where:'platform.deepseek.com, API keys'},
 openrouter:{label:'OpenRouter',by:'One key, hundreds of models',icon:'openrouter',kind:'openai',hint:'sk-or-…',where:'openrouter.ai, Keys'}};
const base=p=>process.env.AI_BASE||BASES[p];
async function http(url,o={}){const r=await fetch(url,{...o,signal:AbortSignal.timeout(o.timeout||45000),redirect:'error'});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={}}
 if(r.status===401||r.status===403)throw new Error('That key was not accepted. Copy it again from the provider.');if(r.status===429)throw new Error('The AI said you are out of credit or going too fast. Check your plan with them.');if(!r.ok)throw new Error('The AI service had a problem ('+r.status+'). Try again.');return j}
const hdr=(p,key)=>PROVIDERS[p].kind==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:PROVIDERS[p].kind==='gemini'?{'x-goog-api-key':key}:{authorization:'Bearer '+key};
// natural "newest first" pick when the provider does not sort for us
const pick=(p,ids)=>{ids=ids.filter(Boolean);const pref={anthropic:/sonnet|opus|haiku/,openai:/^gpt-[\d.]+$/,gemini:/gemini-[\d.]+-(pro|flash)$/,grok:/grok/,mistral:/large|medium/,deepseek:/chat/,openrouter:/anthropic\/claude|openai\/gpt/}[p]||/./;
 const c=ids.filter(i=>pref.test(i));const pool=c.length?c:ids;return pool.sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))[0]||ids[0]};
async function models(p,key){const k=PROVIDERS[p].kind;
 if(k==='gemini'){const j=await http(base(p)+'/v1beta/models?pageSize=200',{headers:hdr(p,key)});return (j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name).replace(/^models\//,''))}
 const j=await http(base(p)+(k==='anthropic'?'/v1/models?limit=100':'/models'),{headers:hdr(p,key)});return (j.data||[]).map(m=>m.id)}
// connect = ask the provider for the model list with the key. If that works, the key is real.
async function check(p,key){if(!PROVIDERS[p])throw new Error('Unknown AI');const ids=await models(p,key);if(!ids.length)throw new Error('This key works, but no models are open to it yet.');return {model:pick(p,ids),count:ids.length}}
async function ask(p,key,model,system,user,max=1500){const k=PROVIDERS[p].kind;
 if(k==='anthropic'){const j=await http(base(p)+'/v1/messages',{method:'POST',headers:{...hdr(p,key),'content-type':'application/json'},body:JSON.stringify({model,max_tokens:max,system,messages:[{role:'user',content:user}]})});return (j.content||[]).map(c=>c.text||'').join('')}
 if(k==='gemini'){const j=await http(`${base(p)}/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{...hdr(p,key),'content-type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}]})});return ((j.candidates||[])[0]?.content?.parts||[]).map(x=>x.text||'').join('')}
 const j=await http(base(p)+'/chat/completions',{method:'POST',headers:{...hdr(p,key),'content-type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:system},{role:'user',content:user}]})});return j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content||''}
const SYSTEM=`You design calm, luxury online checkout pages and sales funnels for a small business. Reply with ONLY one JSON object, no other words, with these keys:
"color": one hex color like #2c4a3e that fits the brand and keeps white text readable,
"message": a warm reassurance line under the shop name, max 120 characters,
"button": the word on the pay button, max 12 characters (for example Pay, Reserve, Join),
"headline": a short headline for the offer, max 60 characters,
"bullets": an array of exactly 3 short benefit lines,
"upsell": one gentle add-on offer line shown after paying,
"thanks": a short thank-you message for after payment,
"font": one of Inter, Cormorant, Playfair, Lora, Poppins, DM_Sans, Montserrat,
"shape": one of sharp, soft, round,
"bg": a page background hex color (light or dark that suits the brand),
"cardbg": the card hex color,
"ink": the text hex color with strong contrast on the card,
"btntext": the button text hex color readable on "color".
Never invent prices, awards, or claims. Plain text only.`;
function parse(t){const m=String(t).match(/\{[\s\S]*\}/);if(!m)throw new Error('The AI did not reply in the right shape. Press Create again.');let j;try{j=JSON.parse(m[0])}catch{throw new Error('The AI did not reply in the right shape. Press Create again.')}
 const s=(v,n)=>String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,n);return {color:/^#[0-9a-f]{6}$/i.test(s(j.color,7))?s(j.color,7):'',message:s(j.message,160),button:s(j.button,24),headline:s(j.headline,80),bullets:(Array.isArray(j.bullets)?j.bullets:[]).slice(0,3).map(x=>s(x,100)),upsell:s(j.upsell,160),thanks:s(j.thanks,160),font:s(j.font,12),shape:s(j.shape,8),bg:s(j.bg,7),cardbg:s(j.cardbg,7),ink:s(j.ink,7),btntext:s(j.btntext,7)}}
async function design(p,key,model,brief){const t=await ask(p,key,model,SYSTEM,'Business and goal: '+String(brief).slice(0,800));return parse(t)}
module.exports={PROVIDERS,check,design,parse};
