const fs=require('fs'),d=process.env.CREDIT_DIR?process.env.CREDIT_DIR+'/':'../../_reviews/credits/',out=d+'credit-revisions.ndjson';
const seen=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s).url):[]);
const urls=fs.readFileSync(d+'pages.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.attributions.some(a=>['AUTHOR','TRANSLATOR'].includes(a.type))).map(r=>r.url).filter(u=>!seen.has(u.replace(/^http:/,'https:')));
const relevant=new Set(fs.readFileSync(d+'preboost-credit-evidence.ndjson','utf8').trim().split('\n').map(JSON.parse).filter(x=>x.role==='translator'&&x.branch==='cn').map(x=>x.source));
const queue=urls.filter(u=>relevant.has(u.replace(/^http:/,'https:')));
console.log(queue.length);
(async()=>{while(queue.length){
const batch=queue.splice(0,32);
const query='{'+batch.map((url,i)=>'p'+i+':page(url:'+JSON.stringify(url)+'){url wikidotInfo{revisions{index comment}}}').join(' ')+'}';
const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(35000)});
if(!r.ok)throw Error(r.status);
const {data}=await r.json();
for(const x of Object.values(data)){
 if(!x||!batch.includes(x.url))continue;
 const comments=(x.wikidotInfo?.revisions||[]).filter(r=>r.comment&&r.comment.length<240&&(r.index===0||/译者|翻译|翻譯|譯者|译自|译：[a-z]/i.test(r.comment))).map(r=>[r.index,r.comment]);
 fs.appendFileSync(out,JSON.stringify({url:x.url.replace(/^http:/,'https:'),comments})+'\n');
}
await new Promise(r=>setTimeout(r,520));
}})();
