const fs=require('fs'),d=process.env.CREDIT_DIR?process.env.CREDIT_DIR+'/':'../../_reviews/credits/',out=d+'credit-creators.ndjson';
const seen=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).url):[]);
const urls=fs.readFileSync(d+'pages.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.attributions.some(a=>['AUTHOR','TRANSLATOR'].includes(a.type))).map(r=>r.url).filter(u=>!seen.has(u.replace(/^http:/,'https:')));
const relevant=new Set(fs.readFileSync(d+'preboost-credit-evidence.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(x=>x.rank==='C'||x.role==='translator'&&x.reason==='page').map(x=>x.source));
const queue=urls.filter(u=>relevant.has(u.replace(/^http:/,'https:')));
console.log(queue.length);
(async()=>{while(queue.length){
const batch=queue.splice(0,55);
const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url)+'){url wikidotInfo{createdBy{name wikidotInfo{wikidotId unixName}}}}').join(' ')+'}';
const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(35000)});
if(!r.ok)throw Error(r.status);
const {data}=await r.json();
for(const x of Object.values(data)){
 if(!x||!batch.includes(x.url))continue;
 const u=x.wikidotInfo?.createdBy;
 fs.appendFileSync(out,JSON.stringify({url:x.url.replace(/^http:/,'https:'),name:u?.name,userId:u?.wikidotInfo?.wikidotId,id:u?.wikidotInfo?.unixName})+'\n');
}
await new Promise(r=>setTimeout(r,520));
}})();
