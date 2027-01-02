'use strict';
const fs=require('fs'),path=require('path'),z=require('zlib');
const dir=path.resolve(process.argv[2]),file=dir+'/bylines.ndjson';
const rows=new Map(require(dir+'/resolved.json').map(p=>[p.url,p]));
const seen=new Set(fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l).url):[]);
const board=JSON.parse(z.gunzipSync(fs.readFileSync(path.resolve(__dirname,'../local-data/research-board-audit.json.gz')))).board;
const extra=new Set(fs.readFileSync(dir+'/pages.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(p=>!p.translationOf&&p.attributions.some(a=>a.type==='AUTHOR')).map(p=>p.url.replace(/^http:/,'https:')));
const urls=board.nodes.filter(n=>n[8]===n[11]&&!['en','ru'].includes(n[8])&&(rows.get(n[6])?.authors.length===0||extra.has(n[6]))&&!seen.has(n[6])).map(n=>n[6]);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
console.log(urls.length);
while(urls.length){
 const batch=urls.splice(0,60);
 const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url.replace(/^https:/,'http:'))+'){url wikidotInfo{source}}').join(' ')+'}';
 const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error(r.status);
 const {data,errors}=await r.json();
 if(!data)throw Error(errors[0].message);
 for(const p of Object.values(data)){
  if(!p)continue;
  const source=p.wikidotInfo?.source||'';
  const labels=[];
  for(const match of source.matchAll(/\[\[include\s+[^\]\n]*?author-label-source\s+start\s*=[^\]]{0,550}?\|\s*name\s*=\s*([^\]|\n]+)/gi))labels.push(['module',match[1].trim()]);
  for(const line of source.split(/\r?\n/)){
   if(line.length>450)continue;
   if(/SCP-\d+(-[A-Z]+)?\b.{0,150}\sby\s+\[|^\s*(?:\[\[size [^\]]+\]\]\s*)?autorstwa\s+\[/i.test(line))labels.push(['by',line.trim()]);
   if(/^\s*(?:\*\*)?(?:共同作者|作者|原作者|著者|執筆|共同執筆|文責|저자|작가|autor(?:es)?|作者名|글|글쓴이)(?:\*\*)?\s*[:：]/iu.test(line)&&/\[/.test(line))labels.push(['role',line.trim()]);
   if(/^\s*\|\s*(?:authors?|作者|著者|autor)\s*=/i.test(line))labels.push(['parameter',line.trim()]);
  }
  fs.appendFileSync(file,JSON.stringify({url:p.url.replace(/^http:/,'https:'),labels})+'\n');
 }
 await wait(500);
}
}
run();
