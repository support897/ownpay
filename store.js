// One tiny storage layer. Cloudflare D1 (its own database) when CF_D1_ID is set, a local file otherwise.
// Every row: table, id, account (acct), one lookup key (idx), created, data(JSON).
const fs=require('fs');
const P=s=>s?JSON.parse(s):null;
function file(){const F=process.env.DB_FILE||'db.json';let rows=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};const k=(t,i)=>t+'\u0000'+i,save=()=>fs.writeFileSync(F,JSON.stringify(rows));
 const all=t=>Object.values(rows).filter(r=>r.t===t);
 return{kind:'file',
  async get(t,i){const r=rows[k(t,i)];return r?P(r.data):null},
  async put(t,o){rows[k(t,o.id)]={t,id:o.id,acct:o.acct||null,idx:o._idx||null,created:o.created||0,data:JSON.stringify(o)};save()},
  async del(t,i){delete rows[k(t,i)];save()},
  async list(t,acct,limit=500){return all(t).filter(r=>acct==null||r.acct===acct).sort((a,b)=>b.created-a.created).slice(0,limit).map(r=>P(r.data))},
  async byIdx(t,idx){const r=all(t).find(r=>r.idx===idx);return r?P(r.data):null},
  async listIdx(t,idx){return all(t).filter(r=>r.idx===idx).map(r=>P(r.data))},
  async once(t,i){if(rows[k(t,i)])return false;rows[k(t,i)]={t,id:i,acct:null,idx:null,created:Date.now(),data:'{}'};save();return true}}}
function d1(){const{CF_TOKEN,CF_ACCOUNT,CF_D1_ID}=process.env;const url=`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/d1/database/${CF_D1_ID}/query`;
 const q=async(sql,params=[])=>{const r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+CF_TOKEN,'content-type':'application/json'},body:JSON.stringify({sql,params})});const j=await r.json();if(!j.success)throw new Error('db: '+JSON.stringify(j.errors));return j.result[0]};
 let ready;const init=()=>ready||(ready=(async()=>{await q('CREATE TABLE IF NOT EXISTS rec(tbl TEXT NOT NULL,id TEXT NOT NULL,acct TEXT,idx TEXT,created INTEGER,data TEXT NOT NULL,PRIMARY KEY(tbl,id))');
  await q('CREATE INDEX IF NOT EXISTS rec_acct ON rec(tbl,acct,created)');await q('CREATE INDEX IF NOT EXISTS rec_idx ON rec(tbl,idx)')})());
 const run=async(s,p)=>{await init();return (await q(s,p))};
 return{kind:'d1',
  async get(t,i){const r=(await run('SELECT data FROM rec WHERE tbl=? AND id=?',[t,i])).results[0];return r?P(r.data):null},
  async put(t,o){await run('INSERT INTO rec(tbl,id,acct,idx,created,data) VALUES(?,?,?,?,?,?) ON CONFLICT(tbl,id) DO UPDATE SET acct=excluded.acct,idx=excluded.idx,created=excluded.created,data=excluded.data',[t,o.id,o.acct||null,o._idx||null,o.created||0,JSON.stringify(o)])},
  async del(t,i){await run('DELETE FROM rec WHERE tbl=? AND id=?',[t,i])},
  async list(t,acct,limit=500){const r=acct==null?await run('SELECT data FROM rec WHERE tbl=? ORDER BY created DESC LIMIT ?',[t,limit]):await run('SELECT data FROM rec WHERE tbl=? AND acct=? ORDER BY created DESC LIMIT ?',[t,acct,limit]);return r.results.map(x=>P(x.data))},
  async byIdx(t,idx){const r=(await run('SELECT data FROM rec WHERE tbl=? AND idx=? LIMIT 1',[t,idx])).results[0];return r?P(r.data):null},
  async listIdx(t,idx){return (await run('SELECT data FROM rec WHERE tbl=? AND idx=?',[t,idx])).results.map(x=>P(x.data))},
  async once(t,i){const r=await run('INSERT OR IGNORE INTO rec(tbl,id,created,data) VALUES(?,?,?,?)',[t,i,Date.now(),'{}']);return r.meta.changes>0}}}
module.exports=process.env.CF_D1_ID?d1():file();
