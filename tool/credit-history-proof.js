'use strict';
const norm=s=>s.normalize('NFKC').trim().toLowerCase();
function creditFields(text){
 const fields={author:[],translator:[]};
 if(/撤換|重譯|重译|文件名|图片|图像|插画|配图|封面|素材|角色扮演|假冒|并非|不是|撤销|错误署名|误署|纠正署名|更换译者|译者不明|作者不明|匿名|不详|未知|删除|移除|更正|https?:\/\/(?!scp-wiki\.wikidot\.com\/scp-)/iu.test(text))return fields;
 const parts=text.normalize('NFKC').replace(/[，；。]/g,'\n').replace(/(^|[\n;,\s])((?:原)?作者|译者|譯者|翻[译譯]者?)\s*:/gu,'\n$2:');
 for(const m of parts.matchAll(/(?:^|\n)(原作者|作者|译者|譯者|翻[译譯]者?):([^\n;]+)/gu)){
  const role=m[1].endsWith('作者')?'author':'translator';
  const name=m[2].split(/\s+(?:校对|校對|搬运|更新|整理|编辑|格式|搬運|修订)/)[0].trim();
  if(!name||/[:?<>]|校[对對]|搬[运運]|更新|图片|编辑|润色|注释|修订|协助|修改|评论|重写|重寫|改写|感谢|原文|注：|(?:译者|作者)/iu.test(name))continue;
  for(const n of name.split(/\s*(?:,|、|&|与|及|和)\s*/u)){
   if(n.length>=2&&n.length<=45&&!/[()]/.test(n))fields[role].push(norm(n));
  }
 }
 return fields;
}
function historyIndex(files){
 const entries=new Map();
 const checked=new Map(require('./checked-forum-credits.json').map(x=>[x.url,x]));
 for(const row of files('discussions.ndjson')){
  const {url,thread,comments}=row;
  const seen=checked.get(url);
  if(!thread.startsWith(new URL(url).origin+'/forum/t-'))continue;
  const data={};
  if(seen&&seen.thread===thread&&comments.some(([post,id,text])=>post===seen.post&&id===seen.userId&&text.startsWith(seen.anchor))){
   data.checked={...seen,link:thread+'#post-'+seen.post};
  }
  if(url.startsWith('https://scp-pt-br.wikidot.com/')&&comments.length){
   const [post,userId,text]=comments[0];
   const field=text.match(/(?:^|\n)\s*(?:autor(?:\(a\))? da tradução|tradutor|tradução):\s*([^\n:]{2,55})(?:\n|$)/iu);
   if(field)data.pt={name:norm(field[1]),userId,link:thread+'#post-'+post};
  }
  entries.set(url,data);
 }
 for(const {url,comments} of files('history.ndjson')){
  const data=entries.get(url)||{};
  const fields={author:[],translator:[]};
  for(const [index,id,text] of comments){
   if(index===0&&url==='https://scpko.wikidot.com/scp-111-ko'&&id===1468483&&text.startsWith('제 첫번째 SCP입니다.'))data.self=id;
   if(index===0&&url==='https://scp-wiki.wikidot.com/scp-4962'&&id===1618170&&text.trim()==='Co-authored with Swaghetti')data.coauthor='2139646';
   if(!url.startsWith('https://scp-wiki-cn.wikidot.com/')||text.length>280)continue;
   if(/(?:重[译譯]|撤[换換]|替[换換][译譯]者|[译譯]者(?:不明|有误))/.test(text))data.translationUncertain=true;
   const claims=creditFields(text);
   for(const role of Object.keys(fields)){
    if(role==='author'&&!/\/scp-cn-\d/.test(url)||role==='translator'&&/\/scp-cn-\d/.test(url))continue;
    if(claims[role].length)fields[role].push({index,id,names:claims[role]});
   }
  }
  const initial=comments.find(c=>c[0]===0);
  if(initial&&fields.translator.length===1&&fields.translator[0].index===0&&fields.translator[0].names.length===1&&
    /(?:翻译|翻譯|译者|譯者)[:：]\s*[^\n\t,，;；]{2,50}\s+更新(?:M Element|M Elemet|本人)\s*$/iu.test(initial[2])&&
    !data.translationUncertain&&!comments.some(([i,,text])=>i>0&&/[译譯]者|翻[译譯]/u.test(text))){
    data.translator=fields.translator[0].names[0];
    data.updaterId=initial[1];
  }
  data.fields=fields;
  entries.set(url,data);
 }
 return entries;
}
function proofFor(entries,url,role,p){
 const x=entries.get(url);
 if(!x)return;
 const id=String(p.userId||''),name=norm(p.name),f=x.checked;
 if(f&&id===f.userId){
  if(role==='author'&&['transfer','conflict'].includes(f.role))return {hold:f.role,link:f.link};
  if(f.role===role)return {kind:'forumStatement',link:f.link};
 }
 if(role==='translator'&&x.pt?.name===name&&id===x.pt.userId)return {kind:'forumTranslation',link:x.pt.link};
 if(role==='author'){
  if(id&&f?.coauthorId===id&&f.role==='author')return {kind:'forumCoauthor',link:f.link};
  if(f?.post&&url==='https://scp-pt-br.wikidot.com/scp-045-pt-j'&&id==='5671249'&&f.anchor.includes('A-hazmat'))return {kind:'forumCoauthor',link:f.link};
  if(id&&id===String(x.self))return {kind:'revisionStatement',revision:0,link:url};
  if(x.coauthor===id&&name==='swaghetti')return {kind:'revisionCoauthor',revision:0,link:url};
 }
 const rows=x.fields?.[role]||[];
 if(!rows.length||!rows.every(row=>row.names.includes(name)))return;
 const row=rows.find(r=>r.index>0)||rows[0];
 if(role==='translator'&&(row.index===0||x.translationUncertain))return; // already checked in the first-revision pass
 return {kind:'revisionCredit',revision:row.index,link:url};
}
function contradictsCreator(entries,url,p){
 const rows=entries.get(url)?.fields?.translator;
 if(!rows?.length||rows.some(r=>r.names.includes(norm(p.name))))return false;
 // The comments on these three articles credit a partial translation, not just an update.
 const slug=new URL(url).pathname;
 if((slug==='/scp-2203'&&p.name==='MScarlet')||(['/scp-2223','/scp-2054'].includes(slug)&&p.name==='M Element'))return false;
 return true;
}
module.exports={contradictsCreator,historyIndex,proofFor,creditFields};
