'use strict';
const fs=require('fs'),{file}=require('./branch-snippets'),{parse}=require('parse5');
const d=process.env.CREDIT_DIR?process.env.CREDIT_DIR+'/':'../../_reviews/credits/',out=d+'discussions.ndjson';
function posts(html){
 const attr=(e,k)=>e.attrs?.find(x=>x.name===k)?.value||'';
 function find(e,p){if(p(e))return e;for(const c of e.childNodes||[]){const r=find(c,p);if(r)return r}}
 const plain=e=>!e||['blockquote','script','style'].includes(e.tagName)||/blockquote|signature|quote-block/.test(attr(e,'class'))?'':e.value??(e.tagName==='br'?'\n':(e.childNodes||[]).map(plain).join('')+(e.tagName==='p'?'\n':''));
 const result=[];
 function visit(e){
 const m=attr(e,'id').match(/^post-(\d+)$/);
 if(m){
 const body=find(e,n=>attr(n,'id')==='post-content-'+m[1]);
 const info=find(e,n=>attr(n,'class')==='info');
 const account=info&&find(info,n=>attr(n,'onclick').includes('userInfo('));
 const uid=account&&attr(account,'onclick').match(/userInfo\((\d+)\)/)?.[1];
 if(body&&uid)result.push([m[1],uid,plain(body).trim().slice(0,1500)]);
 return;
 }
 for(const c of e.childNodes||[])visit(c)
 }
 visit(parse(html));return result;
}
module.exports={posts};
if(require.main===module){
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse):[];
const seen=new Set(read(out).map(x=>x.url)),evidence=read(d+'before-history.ndjson');
const urls=[...new Set(evidence.filter(x=>x.rank==='C'||x.reason==='roleAndCreator').map(x=>x.source))].filter(u=>u.includes('.wikidot.com/')&&!seen.has(u));
function local(url){
 const p=file(url,d.slice(0,-1)),u=new URL(url);
 return [p,p.replace('/branches/','/recheck/'),d+'credit-extra-pages/'+u.host+'_'+u.pathname.slice(1)+'.html'].find(p=>fs.existsSync(p));
}
const groups=Object.values(Object.groupBy(urls,u=>new URL(u).host)).sort((a,b)=>b.length-a.length);
async function worker(){
 while(groups.length){
 const group=groups.shift(),order=group.map(url=>({url,path:local(url)})).sort((a,b)=>Number(!!b.path)-Number(!!a.path));
 if(process.env.CREDIT_DIR){
  // Rotate the weekly sample within each branch instead of re-reading its first pages.
  const week=Math.floor(Date.now()/604800000);
  const offset=(week*Number(process.argv[2]||65))%order.length;
  order.push(...order.splice(0,offset));
 }
 let stop=false;
 async function get(u){
 await new Promise(r=>setTimeout(r,520));
 const res=await fetch(u,{signal:AbortSignal.timeout(9000)});
 if([403,429].includes(res.status))stop=true;
 if(!res.ok||new URL(res.url).origin!==new URL(u).origin||new URL(res.url).pathname!==new URL(u).pathname)throw Error(res.status);
 return res.text();
 }
 for(const {url,path} of order.slice(0,Number(process.argv[2]||65))){
 if(stop)break;
 try{
 const html=path?fs.readFileSync(path,'utf8'):await get(url);
 const href=html.match(/href="(\/forum\/t-\d+[^"]*)"[^>]+id="discuss-button"/)?.[1];
 if(!href)continue;
 const thread=new URL(href,url).href;
 const comments=posts(await get(thread));
 fs.appendFileSync(out,JSON.stringify({url,thread,comments})+'\n');
 }catch(e){console.log(url,e.message)}
 }
 }
}
Promise.all(Array.from({length:7},worker));
}
