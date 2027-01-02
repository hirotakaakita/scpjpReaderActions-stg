'use strict';
const {marker}=require('./credit-status');
const canonical=name=>name.normalize('NFKC').trim().toLowerCase();
const role=/^(?:翻訳責任者|翻訳者|訳者|翻訳|翻[译譯]者?|[译譯]者|역자|번역자?|옮긴이|překladatel(?:ka|é)?|překlad|übersetzer(?:in)?|übersetzung|traduttor[ei]|traduttric[ei]|traduzione(?: di)?|tradutor(?:a|es)?|tradução|traducteurs?|traductrices?|traduction|traductor(?:a|es)?|traducido por|traduzido por|traducción|translators?|translated by|перекладач|переклад|tłumaczenie|tłumacz|dịch giả|được dịch sang tiếng việt bởi|người dịch|ผู้แปล|แปลโดย|çevirmen|μεταφραστής)$/iu;
function parseTranslators(lines,valid,known=[]){
 const names=new Map();let status;
 for(const line of lines){
  const cleaned=line.trim().replace(/^=\s+/,'').replace(/\*\*|@@ @@/g,'').replace(/^\|translator=/i,'Translator:').replace(/^((?:tradutor|traduttore|übersetzer|역자|traducido por|traduzido por|được dịch sang tiếng việt bởi))\s+\[\[/iu,'$1: [[');
  const m=cleaned.match(/^([^:：]{1,32})\s*[:：]\s*(.+)$/u);
  if(!m||!role.test(m[1].trim()))continue;
  const text=m[2].replace(/©[︎️]?/g,'').trim();
  if(marker(text)||/^(?:訳者不明|翻訳者不明|unknown translator)$/i.test(text)){status=marker(text)||'unknown';continue}
  const plain=text.replace(/\]\]$/,'').trim();
  const match=known.find(n=>valid(n)&&canonical(n)===canonical(plain));
  if(match){names.set(canonical(match),{name:match});continue}
  // Stop at notes or a different role on the same line.
  if(/(?:改稿|重写|重寫|改写|插图|插畫|版式|画像|イラスト|校正|校閲|감수|삽화|重譯者|illustrat|rewrit|rewritten|revisor|relecture|редактор|biên tập|minh họa)\s*[:：]/iu.test(text))continue;
  const links=[];
  const rest=text.replace(/\s+und (?:wurde )?von\s+.*(?:übernommen|übertragen).*$/iu,'').replace(/\[\[\*?user\s+#?([^\]]+)\]\]/gi,(_,v)=>{links.push(v.trim());return ''});
  if(!/^(?:[\s、，,。&+/]|and|및|와|과|a|e|y|i|und|et|及|与|和)*$/iu.test(rest))continue;
  for(const name of links)if(valid(name))names.set(canonical(name),{name});
 }
 return {names:[...names.values()],status};
}
function applyTranslators(row,record,page,valid,known=[]){
 const {names,status}=parseTranslators(record?.lines||[],valid,[...known,...(page?.attributions||[]).filter(a=>a.type==='SUBMITTER').map(a=>a.user?.name).filter(Boolean)]);
 if(status)row.translatorStatus=status;
 if(!row.translators.length&&names.length){row.translators=names;row.translatorBasis='localByline'}
 else if(names.length>row.translators.length&&row.translators.every(a=>names.some(b=>canonical(b.name)===canonical(a.name)))){
  row.translators.push(...names.filter(a=>!row.translators.some(b=>canonical(a.name)===canonical(b.name))));
  row.translatorBasis='localByline';
 }
 if(row.translators.length||status)return;
 const people=new Map();
 for(const a of page?.attributions||[]){
  if(a.type!=='TRANSLATOR'||!valid(a.user?.name)||/^(?:訳者不明|翻訳者不明|unknown translator)$/i.test(a.user.name))continue;
  people.set(canonical(a.user.name),{name:a.user.name});
 }
 if(people.size){row.translators=[...people.values()];row.translatorBasis='localTranslatorRole'}
}
function profileIndex(profiles){
 const index=new Map();
 for(const p of profiles){
  const w=p.wikidotInfo;
  if(!w?.displayName||!Number.isSafeInteger(w.wikidotId)||w.wikidotId<=0||!/^[a-z0-9_-]+$/i.test(w.unixName)||canonical(w.displayName)!==canonical(p.lookup))continue;
  const k=canonical(p.lookup);
  if(index.has(k)&&index.get(k)?.wikidotId!==w.wikidotId)index.set(k,null);
  else index.set(k,w);
 }
 return index;
}
function enrich(person,index){
 if(/^\d+$/.test(person.userId||'')&&person.avatarUrl?.startsWith('https://www.wikidot.com/avatar.php?userid='+person.userId+'&'))person={...person,avatarUrl:'https://www.wikidot.com/avatar.php?userid='+person.userId};
 const w=index.get(canonical(person.name));
 if(!w||person.userId&&String(person.userId)!==String(w.wikidotId))return person;
 const slug=person.id||person.url?.split('/user:info/')[1];
 if(slug&&canonical(slug)!==canonical(w.unixName))return person;
 return {...person,id:w.unixName,userId:String(w.wikidotId),url:'https://www.wikidot.com/user:info/'+w.unixName,avatarUrl:'https://www.wikidot.com/avatar.php?userid='+w.wikidotId};
}
module.exports={applyTranslators,parseTranslators,profileIndex,enrich};

// Plain labels also require a matching attribution on this page. Never infer the role
// from the account that uploaded the translation.
function additionalTranslators(lines,valid,roles=[]){
 const known=roles.filter(a=>['TRANSLATOR','SUBMITTER'].includes(a.type)).map(a=>a.user?.name).filter(Boolean);
 const cleaned=lines.map(line=>line.replace(/^\|\|=\s*\[\[span class="bt bb"\]\]\s*Dịch bởi\s*\[\[\/span\]\]\s*(\[\[\*?user [^\]]+\]\])\s*\|\|$/iu,'Dịch giả: $1'));
 const labels=cleaned.map(line=>{
  if(!/^\[\[include\s+(?::[\w-]+:)?component:license-box\s/i.test(line))return line;
  const m=line.match(/\|\s*translator\s*=\s*([^|\]]{1,70})(?=\||\]\])/i);
  return m?'Translator: '+m[1].trim():'';
 });
 const parsed=parseTranslators(labels,valid,known);
 if(parsed.status||cleaned.some(l=>/retranslat|traduction précédente|旧訳|再翻訳|重[译譯]|переперевод|搬[運运]|旧版|ancienne traduction|frühere Übersetzung/iu.test(l)))return [];
 return parsed.names;
}
module.exports.additionalTranslators=additionalTranslators;
