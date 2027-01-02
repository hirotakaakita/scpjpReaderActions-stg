'use strict';
const norm=n=>n.normalize('NFKC').trim().toLowerCase();
function translationHeading(s){
 return /翻訳|翻譯|翻译|tradu(?:c|z)|tłumacz|bản dịch|dịch thuật|μεταφρά|translations?/iu.test(s)&&
 !/非本人|非我|未完成|待翻|他者|别人|別人|他人|其他人|非个人|GoI|フォーマット|Tales?|故事のみ|翻译总|原創|原创|関連|相关|引用|協力のみ|Śmietnik|borradores|no traduc|予定|進行|したい|希望|予約|未訳|未翻|plan|future|pendient|recomend|おすすめ|翻訳者一覧|翻訳依頼|募集|リンク集|他の人|他人|原著|自著|共同翻訳者/iu.test(s);
}
function writingHeading(s){
 return /自作|執筆|原创|原創|著作|作品一覧|my (?:works|scps)|^scps?$|original works|standalone scps|scp articles|scps filing list|articoli scritti|artículos originales|moje oryginały|撰写文档|已标记的作品|他的作品|私の作品|我的作品|個人作品|个人作品|^\[\[tab 作品\]\]$|^\[\[tab SCPs?\]\]$|articles? originaux|artículos propios|opere originali|autorskie|eigene werke|창작|tác phẩm gốc|авторські|saját|собственные/iu.test(s)&&
 !/翻[訳译譯]|訳文|翻案|translat|traduc|übersetz|번역|dịch|переклад|画像|挿絵|イラスト|插画|插圖|版式|illustrat|artwork|rewrite|改稿|予定|未完成|他人|推荐|推薦|おすすめ|favorite|favourite|draft|sandbox|collab.*art/iu.test(s);
}
function collect(profile,rendered,headingTest=translationHeading,strict=false){
 const links=new Map(),origin=new URL(profile.url).origin.replace(/^http:/,'https:');
 const levels=[],stack=[];
 for(const line of profile.lines){
  const heading=line.trim().match(/^(\+{1,6})\s+(.{1,120})$/);
  if(heading){levels.length=heading[1].length;levels[levels.length-1]=heading[2];continue}
  if(strict&&/^\s*\[\[\/(?:tab|collapsible)\]\]/i.test(line)){levels.splice(0,levels.length,...(stack.pop()||[]));continue}
  if(/^\s*\[\[\/(?:tab|collapsible)/i.test(line)){levels.length=0;continue}
  if(/^\s*(?:\[\[(?:tab |collapsible )|\|\|~|\*\*[^*]+\*\*\s*$)/i.test(line)){
   if(strict&&/^\s*\[\[(?:tab |collapsible )/i.test(line)){
    stack.push([...levels]);
    if(/(?:Seria [IVX]+|ACCESO REQUIERE ACREDITACIÓN|^\[\[tab SCP \(\d+\)\]\])/i.test(line)&&levels.at(-1)&&headingTest(levels.at(-1)))continue;
   }
   levels.length=0;levels.push(line.slice(0,100));
  }
  const section=levels.filter(x=>x&&(strict||headingTest(x))).at(-1);
  if(!section||!headingTest(section))continue;
  // A literal page chosen by the owner is distinct from a generated author feed.
  const literal=strict&&line.match(/^\s*(?:\|(?:url|page|link|scp)\s*=\s*\/?|\[\[module ListPages name=")(scp-(?:[a-z]{2,5}-)?\d+(?:-[a-z0-9]+)*)(?:"(?: limit="1")?\]\]|\]\])?\s*$/i);
  if(literal)links.set(origin+'/'+literal[1].toLowerCase(),{section,kind:'selectedPage'});
  if(strict&&/(?:\[\[module\s+ListPages|\[\[include|\[\[footnote|^\s*>|挿絵|插图|レイアウト|イラスト担当|画像提供|illustrat(?:ion|ed by)|校正のみ|校閲のみ|proofread|révision seule)/iu.test(line))continue;
  if(/予定|進行中|未訳|未翻|pendiente|未完成/.test(line))continue;
  for(const m of line.matchAll(/https?:\/\/[\w.-]+\/scp-(?:[a-z]{2,5}-)?\d+(?:-[a-z0-9]+)*(?=\s|\]|$)/gi)){
   const url=m[0].replace(/^http:/,'https:');
   if(new URL(url).origin===origin)links.set(url,{section,kind:'portfolioLink'});
  }
  const local=line.replaceAll(origin+'/', '/').replaceAll(origin.replace('https:','http:')+'/', '/');
  for(const m of local.matchAll(/(?:\[\[\[\s*\/?|\[\*?\/)(scp-(?:[a-z]{2,5}-)?\d+(?:-[a-z0-9]+)*)(?=\s|\||\]|$)/gi))links.set(origin+'/'+m[1].toLowerCase(),{section,kind:'portfolioLink'});
 }
 for(const [path,section,generated] of rendered||[]){
  if(translationHeading(section)&&!links.has(origin+path))links.set(origin+path,{section,kind:generated?'translationList':'portfolioLink'});
 }
 return links;
}
function portfolioEvidence(profiles,rendered){
 const index=new Map(),live=new Map(rendered.map(p=>[p.url,p.links]));
 for(const p of profiles){
  if(p.names.length!==1||p.owners.length!==1||norm(p.names[0])!==norm(p.owners[0]))continue;
  const name=p.names[0];
  for(const [url,proof] of collect(p,live.get(p.url)))index.set(url+'\n'+norm(name),{...proof,profile:p.url.replace(/^http:/,'https:')});
 }
 return index;
}
function applyPortfolio(p,page,proofs){
 if(p.translators.length||p.translatorStatus||!page?.translationOf||page.attributions.length!==1)return;
 const who=page.attributions[0];
 if(who.type!=='SUBMITTER'||!who.user?.name)return;
 const name=who.user.name,proof=proofs.get(p.url+'\n'+norm(name));
 if(!proof||p.authors.some(a=>norm(a.name)===norm(name)))return;
 p.translators=[{name}];p.translatorBasis=proof.kind;p.translatorEvidence=proof;
}
module.exports={translationHeading,writingHeading,portfolioEvidence,applyPortfolio,collect};
