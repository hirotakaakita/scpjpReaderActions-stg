'use strict';
const fs=require('fs'),path=require('path'),dir=path.resolve(process.argv[2]);
const file=dir+'/profiles.ndjson',read=f=>fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const seen=new Set(fs.existsSync(file)?read(file).map(x=>x.lookup):[]);
const rows=require(dir+'/resolved.json');
const users=rows.flatMap(r=>[...r.authors,...r.translators,...r.candidates||[]].map(p=>p.name));
for(const page of read(dir+'/pages.ndjson'))for(const a of page.attributions)if(a.type==='TRANSLATOR'||(page.translationOf&&a.type==='SUBMITTER'))users.push(a.user?.name);
const names=[...new Set(users.filter(n=>n&&!seen.has(n)&&n.length<=80&&!n.startsWith('wd:')))];
async function run(){
 while(names.length){
  const batch=names.splice(0,80);
  const query='{'+batch.map((n,i)=>'p'+i+':user(name:'+JSON.stringify(n)+'){name wikidotInfo{displayName wikidotId unixName} authorInfos{site authorPage{url}}}').join(' ')+'}';
  const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(45000)});
  if(!r.ok)throw Error(r.status);
  const {data,errors}=await r.json();if(!data)throw Error(errors[0].message);
  fs.appendFileSync(file,batch.map((lookup,i)=>JSON.stringify({lookup,...data['p'+i]})+'\n').join(''));
  await new Promise(r=>setTimeout(r,550));
 }
}
run();
