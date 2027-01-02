'use strict';
const fs=require('fs'),path=require('path'),{file,clean}=require('./branch-snippets');
const {marker}=require('./credit-status');
const {licenseTranslator}=require('./reviewed-credits');
const norm=s=>s.normalize('NFKC').trim().toLowerCase();
function revisionNames(comments,verifiedTranslator){
 const first=comments.find(([index])=>index===0)?.[1]||'';
 const author=[],translator=[];
 const fields=[...first.matchAll(/(?:^|[\s，,；;|。])((?:原作|原文)?作者|原作者|原作|译者|譯者|翻[译譯]者?|校[对對]|校正|校[阅閱]|更新|搬[运運]|修[订訂]|[审審]核|[编編][辑輯])\s*[:：]\s*/gu)];
 for(const [i,m] of fields.entries()){
  const target=/^(?:译者|譯者|翻[译譯]者?)$/.test(m[1])?translator:/^(?:原作者|原作|作者|原文作者)$/.test(m[1])?author:null;
  if(!target)continue;
  let value=first.slice(m.index+m[0].length,fields[i+1]?.index).split(/[\n\t;；。]/)[0].replace(/\s*(?:簡易|简单)?校[對对].*$/u,'');
  if(target===translator&&verifiedTranslator)value=value.replace(/\s+更新(?:M Element|M Elemet|本人)\s*$/iu,'');
  for(let n of value.split(/\s*[,，、&/]\s*/)){
   n=n.replace(/[（(](?:部[分份][內内]容|部分|主文|附錄|附录|初译|初譯)[)）]$/,'').trim();
   if(!n||n.length>55||marker(n)||/[:：()（）]|不明|未知|匿名|校[对對]|更新|搬运|重写|修订|[译譯]者|不详|deleted|unknown/i.test(n))continue;
   target.push(n);
  }
 }
 // Only use no-colon labels to confirm an existing candidate.
 for(const m of first.matchAll(/(?:^|[\s，；。]|感谢|感謝|谢谢)(?:译者|譯者|翻[译譯]者?)\s*([A-Za-z0-9_-][A-Za-z0-9_.-]{1,45})(?=$|[\s，。；、]|大大)/gu)){
  if(!/^(?:unknown|deleted)$/i.test(m[1]))translator.push(m[1]);
 }
 return {author,translator};
}
function localTranslators(raw,url){
 const s=clean(raw);
 const licensed=licenseTranslator(url,s);
 if(licensed)return [licensed];
 const other=s.match(/Được dịch sang Tiếng Việt bởi ([^,]{1,80}), từ Wiki SCP-VN\. Nguồn bản dịch:\s*(https?:\/\/[^\s]+)/iu);
 if(other&&other[2].replace(/\.$/,'')===url&&/^[\p{L}\d _.()^-]+$/u.test(other[1])&&!/deleted|unknown/i.test(other[1]))return other[1].split(' và ');
 const content=raw.split(/id="page-content"[^>]*>/i)[1]?.slice(0,32000);
 if(!content)return [];
 const field=content.split(/<br\b[^>]*>|<\/p>|<\/div>|<\/li>|<\/tr>/i).map(clean).filter(Boolean).slice(0,35).find(l=>/^(?:翻訳責任者|Překladatel|Übersetzer|Traducteur|역자)\s*[:：]/iu.test(l));
 if(!field)return [];
 const value=field.replace(/^[^:：]+[:：]\s*/,'').replace(/ und (?:wurde )?von .* ins neue Wiki übernommen.*$/iu,'').replace(/ \/ 작가 페이지$/,'');
 if(!value||value.length>100||/match any|correspond|neexistuje|unknown|unbekannt|deleted|不明|█|[#:：()]/iu.test(value))return [];
 return value.split(/\s*(?:,|、| \+ | und | et )\s*/).filter(n=>/^[\p{L}\d ._-]{2,44}$/u.test(n));
}
function signedIds(html){
 const credit=html.split(/id="page-content"[^>]*>/i)[1]?.slice(0,28000)||'';
 const lines=credit.split(/<br\b[^>]*>|<\/p>|<\/div>|<\/li>|<\/tr>/i).slice(0,70);
 for(const line of lines){
  const label=clean(line);
  if(/^(?:Filename|File name|ファイル名|Tên tệp|파일명|文件名|圖像|图片|Imagen|Imagens)\s*[:：]/iu.test(label))break;
  if(!/^(?:Autores|Autoren|Auteurs|저자|著者|作者|Authors)\s*[:：]/iu.test(label))continue;
  if(/(?:翻译|역자|译者|译文|改稿|图像|插图|illustrat|imagen|rewrit|번역|校对|重写)/iu.test(label))continue;
  return [...new Set([...line.matchAll(/userInfo\((\d+)\)/g)].map(m=>m[1]))];
 }
 return [];
}
function postReview(dir){
 const rows=new Map(),input=path.join(dir,'recheck/sample.json');
 rows.signed=new Map();
 if(!fs.existsSync(input))return rows;
 for(const r of JSON.parse(fs.readFileSync(input))){

  const f=file(r.url,dir).replace(/[\\/]branches\//,'/recheck/');
  if(!fs.existsSync(f))continue;
  const raw=fs.readFileSync(f,'utf8');
  if(r.original===r.url){
   const ids=signedIds(raw);
   // The writing roles are described in prose. Only the named writers before the acknowledgements are confirmed.
   if(r.url==='https://scp-wiki-cn.wikidot.com/scp-cn-2228'){
    const pre=raw.split('著作信息').at(-1).split('感谢：')[0];
    const text=clean(pre);
    if(text.includes('最早期的版本由我与lying撰写')&&text.includes('Simon Arran 在初期对项目的描述')&&text.includes('同样由 Confucian Lee 写作')){
     for(const id of ['4530800','5202891','4354147','6591621'])if(pre.includes('userInfo('+id+')'))ids.push(id);
    }
   }
   if(ids.length)rows.signed.set(r.url,ids);
   continue;
  }
  if(!['jp','cn','vn','de','cs','ko','fr'].includes(r.branch)||!r.original)continue;
  const names=localTranslators(raw,r.url);
  if(names.length)rows.set(r.url,names);
 }
 return rows;
}
module.exports={signedIds,revisionNames,localTranslators,postReview,norm};
