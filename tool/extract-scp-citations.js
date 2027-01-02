'use strict';
const fs=require('node:fs'),path=require('node:path');
const {decodeHTML}=require('entities');
const {byline}=require('./credit-status');
const {valid}=require('./resolve-scp-credits');
function citation(url,html){
 if(!html||!url)return;
 const u=new URL(url);
 if(u.hostname!=='scp-wiki.wikidot.com')return;
 const match=/Cite this page as:[\s\S]{0,550}?<blockquote>\s*<p>"<a href="([^"]+)">[^<]+<\/a>" by ([^\n]{1,500}?), from the /i.exec(html);
 if(!match||match[1]!==u.pathname)return;
 const plain=match[2].replace(/<\/?(?:strong|em|span|b|i|a)(?:\s[^>]*)?>/gi,'');
 if(/[<>]/.test(plain))return;
 const text=decodeHTML(plain);
 const original=text.split(/,?\s+(?:(?:then )?rewritten|rewrite by |edited by |from a concept by )/i)[0];
 if(/original by|translated by|adapted by|based on|originally by|revised by|with assistance|illustrat/i.test(original))return;
 const parts=original.split(/,\s*(?:and |& )?|\s+(?:and|&)\s+/i).map(s=>s.trim());
 const names=parts.filter(valid),state=byline(parts);
 if((!names.length&&!state.status)||names.some(n=>n.length>80))return;
 return {text,...state,authors:names.map(name=>({name}))};
}
function extract(dir){
 const result={};
 for(const file of fs.readdirSync(dir+'/en').filter(s=>s.endsWith('.json'))){
  for(const {url,raw_content} of Object.values(JSON.parse(fs.readFileSync(dir+'/en/'+file)))){
   const record=citation(url,raw_content);
   if(record)result[url]={...record,file};
  }
 }
 fs.writeFileSync(dir+'/citations.json',JSON.stringify(result));
 console.log(Object.keys(result).length);
}
if(require.main===module)extract(path.resolve(process.argv[2]));
module.exports={citation};
