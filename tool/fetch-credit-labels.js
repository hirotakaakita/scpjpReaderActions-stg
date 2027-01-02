'use strict';
const fs=require('fs'),path=require('path'),z=require('zlib');
const dir=path.resolve(process.argv[2]),file=dir+'/source-labels.ndjson';
const rows=new Map(require(dir+'/resolved.json').map(p=>[p.url,p]));
const seen=new Set(fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l).url):[]);
const board=JSON.parse(z.gunzipSync(fs.readFileSync(path.resolve(__dirname,'../local-data/research-board-audit.json.gz')))).board;
const extra=new Set(fs.readFileSync(dir+'/pages.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(p=>!p.translationOf&&p.attributions.some(a=>a.type==='AUTHOR')).map(p=>p.url.replace(/^http:/,'https:')));
const urls=board.nodes.filter(n=>n[8]===n[11]&&n[8]!=='ru'&&(rows.get(n[6])?.authors.length===0||extra.has(n[6]))&&!seen.has(n[6])).map(n=>n[6]);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
console.log(urls.length);
while(urls.length){
 const batch=urls.splice(0,50);
 const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url.replace(/^https:/,'http:'))+'){url wikidotInfo{source}}').join(' ')+'}';
 const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error(r.status);
 const {data,errors}=await r.json();
 if(!data)throw Error(errors[0].message);
 for(const p of Object.values(data)){
  if(!p)continue;
  const source=p.wikidotInfo?.source||'';
  const labels=source.split(/\r?\n/).filter(l=>/^\s*(?:\*\*)?(?:authors?|written by|作者|著者|共著者|合著者|共同作者|合著|共著|原著者|autores|autori|autores del artículo|autorzy|공동 저자|공저자|原作者|저자|작가|автор(?:и| об'єкта)?|autor(?:es)?|auteur|autore|ผู้เขียน|ผู้แต่ง|tác giả|szerző|yazar|المؤلف|συγγραφέας)(?:\*\*)?\s*[:：]/iu.test(l)&&l.length<400);
  fs.appendFileSync(file,JSON.stringify({url:p.url.replace(/^http:/,'https:'),labels})+'\n');
 }
 await wait(600);
}
}
run();
