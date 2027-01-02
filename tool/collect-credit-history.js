const fs=require('fs'),d=process.env.CREDIT_DIR?process.env.CREDIT_DIR+'/':'../../_reviews/credits/',out=d+'history.ndjson';
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse):[];
const seen=new Set(read(out).map(x=>x.url));
const evidence=read(d+'before-history.ndjson');
const urls=[...new Set(evidence.filter(x=>x.rank==='C'||x.reason==='roleAndCreator'||x.reason==='linkedTranslator'&&x.branch==='cn').map(x=>x.source))].filter(u=>u.includes('.wikidot.com/')&&!seen.has(u));
const queue=urls.sort((a,b)=>a.split('/').pop().localeCompare(b.split('/').pop()));
console.log(queue.length);
(async()=>{while(queue.length){
 const batch=queue.splice(0,48);
 const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url.replace('https:','http:'))+'){url wikidotInfo{revisions{index comment userWikidotId}}}').join(' ')+'}';
 try{
 const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(40000)});
 if(!r.ok)throw Error(r.status);
 const {data}=await r.json();
 for(const x of Object.values(data)){
 if(!x?.wikidotInfo?.revisions?.length)continue;
 const url=x.url.replace(/^http:/,'https:');if(!batch.includes(url))continue;
 const comments=x.wikidotInfo.revisions.filter(y=>y.comment?.trim()&&y.comment.length<=700).map(y=>[y.index,y.userWikidotId,y.comment]);
 fs.appendFileSync(out,JSON.stringify({url,comments})+'\n');
 }
 }catch(e){console.log(e.message);if(e.message==='429')break}
 await new Promise(r=>setTimeout(r,500));
}})();
