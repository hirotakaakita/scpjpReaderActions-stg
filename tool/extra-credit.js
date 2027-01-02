'use strict';
const fs=require('fs'),path=require('path');
const {marker}=require('./credit-status');
const canonical=s=>s.normalize('NFKC').trim().toLowerCase();
function field(line){
 const text=line.normalize('NFKC').replace(/^=\s+/,'').replace(/\*\*|@@ @@/g,'').trim();
 if(/(?:filename|image-block|illustrat|image by|artwork|画像|插图|版式|ファイル名|tên tệp|파일명|翻译者|翻訳者|译者|translated by|based on|改稿|rewritten by.*?authored by)/iu.test(text))return;
 const cn=text.match(/^(?:本文作者[为為]|作者[为為]?|由)\s*\[\[\*?user\s+([^\]]+)\]\](?:创作|創作|撰写|執筆|写作|[,，。]|$)/iu);
 if(cn&&(!text.startsWith('由')||/创作|創作|撰写|執筆|写作/u.test(text)))return [cn[1].trim()];
 const match=text.match(/^\[\[include\s+[^\]]*?license-box(?=\s|\|)[^\]]{0,150}?(?:\||\s)authors?\s*=\s*(.+)$/i)||
 text.match(/^(?:\|comments=\s*)?(?:原著者|escrito por|autoren|autora|original-autor|orginal-autor|ผู้แต่งต้นฉบับ|원 저자|원작|著作権者|作者|原作者|共同作者|著者|執筆者|作者名|저자|작가|글쓴이|autores?|autor(?:zy)?|auteurs?|authors?|tác giả|автор)\s*[:：]\s*(.+)$/iu)||
 text.match(/^(?:(?:article |authored |written )by|escrito por|creado por)\s+(.+)$/iu);
 if(!match)return;
 const raw=match[1].split(/,?\s+(?:rewritten|edited) by\s+/i)[0];
 const plain=raw.replace(/\[\[\*?user\s+#?([^\]]+)\]\]/gi,'$1').replace(/\[\[\[\/?[\w:-]+\|\s*([^\]]+)\]\]\]/g,'$1').split('|')[0].replace(/\]\]\s*$/,'').replace(/^[©︎\s]+/,'').replace(/\.$/,'').trim();
 if(!plain||/[\[\]{}<>:=\/@]|(?:licen[cs]e|illustrat|rewrit|image|翻译|协助|校对)/iu.test(plain))return;
 return plain.split(/\s*(?:,|，|、|&)\s*|\s+(?:and|oraz|y|và|et|및)\s+/iu).map(v=>v.trim()).filter(v=>v.length&&v.length<60);
}
function buildExtra(dir,files,native,byUrl){
 const assets=new Map(),aliases=new Map(),translated=new Map(),entries=new Map(),excluded=new Set(),unknown=new Set();
 const sample=path.join(dir,'recheck/sample.json');
 if(fs.existsSync(sample))for(const x of JSON.parse(fs.readFileSync(sample)))excluded.add(x.url);
 function add(url,lines,english=false){
  if(excluded.has(url))return;
  const source=native.get(url);
  if(!source||!byUrl.has(source))return;
  const names=new Set();
  for(const line of lines){
   if(/(?:ライセンス表記|ファイル名|画像名|image name|filename|file name|tên tệp|파일명|文件名|画像は|素材提供|credit:end|license-box-end)/iu.test(line))break;
   if(/著作権者/u.test(line)&&!lines.some(l=>/credit:start|翻訳責任者/.test(l)))continue;
   if(english&&!/^(?:\[\[include|(?:article |authored |written )?by )/i.test(line.trim().replace(/\*\*/g,'')))continue;
   if(/^(?:\[\[include\s.*?license-box-end|(?:File ?name|Image name|ファイル名|文件名|Tên tệp|파일명)\s*[:：])/i.test(line.trim()))break;
   const found=field(line);
   if(!found)continue;
   if(url===source&&found.length&&found.every(marker))unknown.add(url);
   for(const n of found)names.add(canonical(n));
   break;
  }
  if(names.size){
   if(!entries.has(source))entries.set(source,new Map());
   entries.get(source).set(url,names);
  }
 }
 for(const f of ['credit-extra-source.ndjson','credit-extra-cross.ndjson']){
  for(const r of files(f))add(r.url,r.lines);
 }
 for(const f of ['credit-extra-en.ndjson','credit-extra-joke.ndjson'])for(const r of files(f))add(r.url,r.lines,true);
 for(const r of files('credit-assets-en.ndjson'))assets.set(r.url,new Set(r.names.map(canonical)));
 const pageDir=path.join(dir,'credit-extra-pages');
 for(const f of fs.existsSync(pageDir)?fs.readdirSync(pageDir):[]){
  const url='https://'+f.replace('_','/').replace(/\.html$/,'');
  if(!byUrl.has(url)||excluded.has(url))continue;
  const raw=fs.readFileSync(path.join(pageDir,f),'utf8');
  const label=require('./reviewed-credits').licenseTranslator(url,require('./branch-snippets').clean(raw));
  if(label)translated.set(url,label);
  if(!url.startsWith('https://scp-wiki-de.'))continue;
  const m=raw.match(/Übersetzer(?:in)?:<\/strong>\s*<span class="printuser[^>]*><a href="https?:\/\/www.wikidot.com\/user:info\/([\w-]+)"[^>]*userInfo\((\d+)\)[^>]*><img [^>]*alt="([^"]+)"/i);
  if(!m)continue;
  const original=byUrl.get(url).translators.find(t=>t.name===m[3]+')');
  if(!original||original.userId)continue;
  const prev=aliases.get(original.name);
  if(prev===null||prev&&prev.userId!==m[2])aliases.set(original.name,null);
  else aliases.set(original.name,{name:m[3],id:m[1],userId:m[2],url:'https://www.wikidot.com/user:info/'+m[1],avatarUrl:'https://www.wikidot.com/avatar.php?userid='+m[2]});
 }
 return {entries,unknown,excluded,assets,aliases,translated};
}
if(require.main===module){
 const dir=path.resolve(process.argv[2]),lines=[],assets=[];
 for(const f of fs.readdirSync(dir+'/en').filter(f=>f.endsWith('.json'))){
  for(const x of Object.values(JSON.parse(fs.readFileSync(dir+'/en/'+f)))){
   if(!x.url||!x.raw_source)continue;
   const html=x.raw_content||'',idx=html.lastIndexOf('Cite this page as:');
   if(idx>=0){
    const license=require('./branch-snippets').clean(html.slice(idx));
    const names=[...license.matchAll(/(?:File ?name|Name):.{1,250}?\bAuthors?: (.{1,120}?) (?:License|Source Link|Source):/gi)].flatMap(m=>m[1].split(/, | and | & /i));
    if(names.length)assets.push(JSON.stringify({url:x.url,names}));
   }
   const src=x.raw_source.split(/\r?\n/),start=src.findIndex(l=>/\[\[include\s+.*?license-box(?:\s|\|)/i.test(l));
   const raw=src.slice(0,start<0?100:start+1).filter(l=>l.length<400&&(field(l)||/filename|image name|file name/i.test(l))); 
   if(raw.length)lines.push(JSON.stringify({url:x.url,lines:raw}));
  }
 }
 fs.writeFileSync(dir+'/credit-extra-en.ndjson',lines.join('\n')+'\n');
 fs.writeFileSync(dir+'/credit-assets-en.ndjson',assets.join('\n')+'\n');
 console.log(lines.length,assets.length);
}
module.exports={field,buildExtra};
