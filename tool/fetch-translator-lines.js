'use strict';
const fs=require('fs'),path=require('path'),z=require('zlib');
const dir=path.resolve(process.argv[2]),file=dir+'/translator-lines.ndjson',extra=process.argv.includes('--additional'),output=extra?dir+'/additional-translators.ndjson':file;
const rows=new Map(require(dir+'/resolved.json').map(r=>[r.url,r]));
const seen=new Set(fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).url):[]);
const source=path.resolve(__dirname,'../local-data/research-board-sources');
const board=JSON.parse(z.gunzipSync(fs.readFileSync(source+'/../research-board-audit.json.gz'))).board;
const translations=new Set(board.nodes.flatMap(n=>n[13].filter(([b])=>n[8]!==b&&!(n[8]==='zh'&&b==='zh-tr')&&n[8]!=='other').map(p=>p[1])));
const urls=[];
for(const f of fs.readdirSync(source).filter(f=>f.endsWith('.json.gz')))for(const {url,record:r} of JSON.parse(z.gunzipSync(fs.readFileSync(source+'/'+f)))){
 const p=rows.get(url);if(!p||p.branch==='ru'||seen.has(url)||!translations.has(url)||p.translators.length)continue;
 if(extra||r.authors?.some(a=>a.name&&!p.authors.some(b=>a.name===b.name)))urls.push(url);
}
urls.sort((a,b)=>Number(rows.get(b).branch==='jp')-Number(rows.get(a).branch==='jp'));
if(extra){
 const done=new Set(fs.existsSync(output)?fs.readFileSync(output,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s).url):[]);
 const grouped=Object.groupBy(urls.filter(u=>!done.has(u)&&u.includes('.wikidot.com/')),u=>rows.get(u).branch);
 urls.splice(0,urls.length,...Object.values(grouped).flatMap(list=>list.slice(0,Number(process.env.CREDIT_BRANCH_LIMIT||150))));
}
console.log(urls.length);if(process.argv.includes('--count'))process.exit();
async function run(){
 while(urls.length){
  const batch=urls.splice(0,65);
  const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url.replace(/^https:/,'http:'))+'){url wikidotInfo{source}}').join(' ')+'}';
  const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw Error(r.status);
  const {data,errors}=await r.json();if(!data)throw Error(errors[0].message);
  for(const p of Object.values(data)){
   if(!p||!batch.includes(p.url.replace(/^http:/,'https:')))continue;
   const lines=(p.wikidotInfo?.source||'').split(/\r?\n/).filter(l=>l.length<350&&/(?:翻[訳译譯]|[訳译譯]者|譯文|번역|역자|옮긴이|překl|überset|traduc|tradutt|traduz|tradutor|traduç|translator|translated by|перекла|tłumacz|chuyển ngữ|dịch|ผู้แปล|แปลโดย|μετάφρα|çevir)/iu.test(l)&&/(?:\[|:|：|=)/.test(l)).slice(0,8);
   fs.appendFileSync(output,JSON.stringify({url:p.url.replace('http:','https:'),lines})+'\n');
  }
  await new Promise(r=>setTimeout(r,450));
 }
}
run();
