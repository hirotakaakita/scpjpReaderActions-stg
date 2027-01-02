const fs=require('fs'),crypto=require('crypto'),{decodeHTML}=require('entities');
const clean=s=>decodeHTML(s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const file=(url,dir='../../_reviews/credits')=>dir+'/branches/'+crypto.createHash('sha256').update(url).digest('hex')+'.html';
module.exports={clean,file};
if(require.main===module){
const d='../../_reviews/credits/',rows=new Map(JSON.parse(fs.readFileSync(d+(process.argv[4]||'resolved')+'.json')).map(r=>[r.url,r]));
for(const r of JSON.parse(fs.readFileSync(d+'branches/sample.json')).slice(+process.argv[2]-1,+process.argv[3])){
 const p=rows.get(r.url);
 console.log(r.no,r.branch,r.url.split('/').pop(),p.authors.map(a=>a.name).join('+'), '/',p.translators.map(a=>a.name).join('+'));
 for(const url of new Set([r.url,r.original])){
 if(!url||!fs.existsSync(file(url)))continue;
 const s=clean(fs.readFileSync(file(url),'utf8'));
 console.log((s.match(/.{0,12}(?:著作権者|翻訳責任者|著者[：:]|译者|作者[：:]|，作者|譯者|Tác giả:|dịch sang tiếng Việt bởi|author[: ]|written by|by:|autor[: ]|traduc|traduz|tradutt|traduit|auteur|překlad|überset|번역|저자|tłumacz|перекла|ผู้แปล|μετάφρα|çevir|original by|translated by).{0,90}/gi)||[]).slice(0,4).join(' ').slice(0,310));
 }
}}
