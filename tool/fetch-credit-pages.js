'use strict';
const fs=require('fs'),path=require('path');
const dir=path.resolve(process.argv[2]),file=dir+'/pages.ndjson';
const seen=new Set(fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line).url):[]);
const urls=[...new Set(require(dir+'/direct.json').map(p=>p.url.replace(/^https:/,'http:')).filter(url=>!seen.has(url)&&new URL(url).hostname.endsWith('.wikidot.com')))];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function worker(){
 while(urls.length){
 const batch=urls.splice(0,200);
 const query='{'+batch.map((url,j)=>'p'+j+':page(url:'+JSON.stringify(url)+'){url attributions{type user{name}} translationOf{url attributions{type user{name}}}}').join(' ')+'}';
 for(let attempt=0;attempt<4;attempt++){
 try{
 const r=await fetch('https://apiv1.crom.avn.sh/graphql',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error(r.status);
 const {data,errors}=await r.json();
 if(!data)throw Error(errors[0].message);
 const pages=batch.map((url,j)=>data['p'+j]).filter((p,j)=>p?.url===batch[j]);
 fs.appendFileSync(file,pages.map(p=>JSON.stringify(p)+'\n').join(''));
 if(urls.length%2000<200)console.log(urls.length,pages.length);
 break;
 }catch(e){console.log(e.message);if(attempt===3)throw e;await wait(3000*2**attempt)}
 }
 await wait(500);
 }
}
Promise.all([worker(),worker()]);
