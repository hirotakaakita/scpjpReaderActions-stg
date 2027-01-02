'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {marker,byline,protect}=require('./credit-status');
const key=s=>s.normalize('NFKC').toLowerCase().replace(/[ _-]/g,'');
const valid=s=>!!s?.trim()&&s.trim()!=='&'&&!marker(s)&&!/^(?:\(user deleted\)|(?:an )?unknown(?: author)?|account deleted|\(sccount-deleted\)|\?+|int staff|wd:deleted-\d+|https?:\/\/.*|anonymous|anon|deleted(?: user)?|staff|scp[- ]?(?:wiki|ru|foundation)|wikidot|admin|作者不明|著者不明|訳者不明|匿名|不明|SCP財団|佚名|无名氏|anonyme|desconocido|неизвестно|\[deleted\])$/iu.test(s.trim());
const sig=people=>people.map(p=>key(p.name)).sort().join('|');
const roles=(page,type)=>page?.attributions?.filter(a=>a.type===type&&valid(a.user?.name)).map(a=>({name:a.user.name}))||[];
const site=b=>b==='zh-tr'?'zh':b;
function linkedByline(labels){
 const result=new Map();
 for(const label of labels){
  const field=label.replace(/\*\*/g,'').match(/^\s*(作者|著者|共著者|合著者|共同作者|著作|공동 저자|저자|작가|autores?|autor|autori|autorzy|authors?|tác giả|ผู้เขียน|автор(?:и| об'єкта)?)\s*[:：]\s*(.*)$/iu);
  if(!field)return [];
  const residue=field[2].replace(/[©\uFE0E\uFE0F]/g,'').replace(/\[\[\*?user\s+#?([^\]]+)\]\]/gi,(_,value)=>{
   const name=value.trim();
   if(valid(name))result.set(key(name),{name});
   return '';
  });
  if(!/^(?:[\s、，,。&+/]|and|及|与|和|및|y|e|i|feat\.)*$/iu.test(residue))return [];
 }
 return [...result.values()];
}
function expandAuthors(existing,reference){
 if(!existing.length||reference.length<=existing.length)return existing;
 const names=new Set(reference.map(a=>key(a.name)));
 if(names.size!==reference.length||!existing.every(a=>names.has(key(a.name))))return existing;
 return [...existing,...reference.filter(a=>!existing.some(b=>key(a.name)===key(b.name)))];
}
function resolveWork(node,rows,pages,ru,citations={},portfolios=new Map()){
 const origin=node[8],native=rows.filter(p=>site(p.branch)===origin||origin==='sk'&&p.branch==='cs');
 const primary=native.length===1?native[0]:null;
 const page=primary&&pages.get(primary.url);
 const citation=primary&&citations[primary.url];
 const author=page&&!page.translationOf?roles(page,'AUTHOR'):[];
 const submitter=page&&!page.translationOf?roles(page,'SUBMITTER'):[];
 // Absence of a credit is different from a publisher declaring it unknown.
 const nativeStatus=page&&!page.translationOf?byline((page.attributions||[]).filter(a=>a.type==='AUTHOR').map(a=>a.user?.name)):{};
 const restricted=citation?.status?citation:!citation&&nativeStatus.status?{...nativeStatus,authors:author}:null;
 const votes=new Map();
 for(const p of rows){
  if(p.authors.length){
   const k=sig(p.authors);
   if(!votes.has(k))votes.set(k,[]);
   votes.get(k).push(p);
  }
 }
 const ranked=[...votes.values()].sort((a,b)=>b.length-a.length);
 const top=ranked[0]||[], common=top.length&&top.length>(ranked[1]?.length||0);
 let people=[],basis='missing',sources=[];
 const select=(list,kind,urls)=>{people=list;basis=kind;sources=urls};
 const useVote=list=>select(list[0].authors,'workCredit',list.map(p=>p.url));
 const ambiguous=node[4]!=='scp-001-ex'&&/^(?:[a-z]{2}:)?scp-(?:[a-z]+-)?001(?:-[a-z]{2,3})?$/.test(node[4]);
 if(restricted){
  for(const p of rows)protect(p,primary.url,restricted);
 }else if(!ambiguous&&primary){
  // Keep the actual page's user IDs. Never combine contradictory bylines.
  const cited=citation?.authors||[];
  const consensus=author.length&&sig(author)===sig(cited);
  if(consensus||cited.length){
   // Image credits can masquerade as local authors. A page's own explicit
   // byline takes precedence when it disagrees with its generic author links.
   for(const p of rows){
    if(!p.authors.length||sig(p.authors)===sig(cited))continue;
    if(!consensus){
     if(author.length)continue;
     // Preserve additional coauthors when one byline is a subset of the other.
     const shared=p.authors.filter(a=>cited.some(b=>key(a.name)===key(b.name)));
     const extras=p.authors.filter(a=>!shared.includes(a));
     const translatorOnly=p!==primary&&shared.length===cited.length&&extras.length>0&&
       extras.every(a=>p.translators.some(t=>t.id&&t.id===a.id));
     if(!translatorOnly&&shared.length===Math.min(cited.length,p.authors.length))continue;
    }
    p.previousAuthors=p.authors;
    p.authors=cited.map(a=>{
     const alias=a.name.match(/\(([^()]+)\)$/)?.[1];
     const prior=p.authors.find(b=>key(b.name)===key(a.name)||alias&&key(b.name)===key(alias));
     return prior?{...prior,name:a.name}:a;
    });
    p.basis=consensus?'confirmedOriginal':'licenseCitation';p.sources=[primary.url];
   }
  }
  const complete=cited.length?(/(?:edited|rewritten|rewrite) by /i.test(citation.text||'')?cited:expandAuthors(cited,author)):author;
  if(complete.length>1){
   for(const p of rows){
    const extended=expandAuthors(p.authors,complete);
    if(extended!==p.authors){
     p.authors=extended;
     p.coauthorEvidence={source:primary.url,kind:citation?'citation':'AUTHOR'};
    }
   }
  }
  if(primary.authors.length)select(primary.authors,'originalCredit',[primary.url]);
  else if(citation)select(complete,'licenseCitation',[primary.url]);
  else if(author.length)select(author,'originalAuthor',[primary.url]);
  else if(origin==='ru'&&/-ru(?:-|$)/.test(node[4])&&ru.get(primary.url)?.length)select(ru.get(primary.url),'ruOriginal',[primary.url]);
  else if(common&&top.length>=2)useVote(top);
  else if(submitter.length&&votes.has(sig(submitter)))useVote(votes.get(sig(submitter)));
  else if(!votes.size&&submitter.length===1){
   const entry=portfolios.get(primary.branch+':'+key(submitter[0].name));
   if(entry?.links.includes(primary.url)&&new URL(entry.profile).host===new URL(primary.url).host){
    select([entry.person],'portfolio',[entry.profile,primary.url]);
   }else select(submitter,'submitterCandidate',[primary.url]);
  }
 }else if(!ambiguous&&!native.length&&ranked.length===1&&top.length>=2)useVote(top);
 for(const p of rows){
  const local=pages.get(p.url);
  if(!p.translators.length&&site(p.branch)!==origin&&local?.translationOf?.url?.replace(/^http:/,'https:')===primary?.url&&primary)p.translators=roles(local,'TRANSLATOR');
  if(restricted)continue;
  if(p.authors.length){p.basis??='direct';continue}
  if(!ambiguous&&!primary&&citations[p.url]&&origin==='nd'&&/-nd$/.test(p.url)){
   p.authors=citations[p.url].authors;p.basis='licenseCitation';p.sources=[p.url];continue;
  }
  p.basis=basis;
  if(basis==='submitterCandidate')p.candidates=people;
  else p.authors=people;
  if(people.length)p.sources=sources;
 }
 return {primary,submitter,top,common};
}
function build(dir,blind=false){
 const rows=JSON.parse(fs.readFileSync(dir+'/direct.json')),byUrl=new Map(rows.map(p=>[p.url,p]));
 for(const p of rows){p.authors=p.authors.filter(a=>valid(a.name));p.basis=p.authors.length?'direct':'missing'}
 const pages=new Map(fs.readFileSync(dir+'/pages.ndjson','utf8').trim().split('\n').filter(Boolean).map(s=>{const p=JSON.parse(s);return [p.url.replace(/^http:/,'https:'),p]}));
 // For the offline evaluation, hide the reference labels before resolving works.
 if(blind)for(const p of pages.values())p.attributions=p.attributions.filter(a=>a.type!=='AUTHOR');
 const data=path.resolve(__dirname,'../local-data'),ru=new Map(),creditNames=new Map();
 for(const file of fs.readdirSync(data+'/research-board-sources').filter(f=>f.endsWith('.json.gz'))){
  for(const {url,record:r} of JSON.parse(z.gunzipSync(fs.readFileSync(data+'/research-board-sources/'+file)))){
   if(!blind&&byUrl.has(url)&&r.authors?.length)creditNames.set(url,r.authors.map(a=>a.name).filter(Boolean));
   if(byUrl.get(url)?.branch==='ru')ru.set(url,[...new Set(r.authors.map(a=>a.name).filter(valid))].map(name=>({name})));
  }
 }
 const board=JSON.parse(z.gunzipSync(fs.readFileSync(data+'/research-board-audit.json.gz'))).board;
 const checks={},citations=JSON.parse(fs.readFileSync(dir+'/citations.json'));
 const records=name=>fs.existsSync(dir+'/'+name)?fs.readFileSync(dir+'/'+name,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
 for(const {url,labels} of records('source-labels.ndjson')){
  const p=byUrl.get(url);
  if(!p||!labels.length)continue;
  const local=pages.get(url);
  if(!local||local.translationOf)continue;
  if(labels.length===1){
   const text=labels[0].replace(/\*\*/g,'').split(/[:：]/).slice(1).join(':').trim();
   if(marker(text)&&!citations[url])citations[url]={text,status:marker(text),authors:[]};
  }
  const structured=linkedByline(labels);
  if(structured.length){
   if(p.authors.length){
    const updated=expandAuthors(p.authors,structured);
    if(updated!==p.authors){p.authors=updated;p.coauthorEvidence={source:url,kind:'linkedByline'}}
   }else if(!roles(local,'AUTHOR').length&&!roles(local,'SUBMITTER').length){
    p.authors=structured;p.basis='sourceCredit';
   }
  }
  if(p.authors.length||labels.length!==1)continue;
  const users=[...labels[0].matchAll(/\[\[\*?user\s+([^\]]+)\]\]/gi)].map(m=>({name:m[1].trim()})).filter(a=>valid(a.name));
  const submitted=roles(local,'SUBMITTER');
  const plain=labels[0].split(/[:：]/).slice(1).join(':').replace(/\*/g,'').trim();
  if(!users.length&&submitted.length===1&&key(plain)===key(submitted[0].name))users.push(submitted[0]);
  const localized=/^\*\*(?:저자|작가|Автор об'єкта)[:：]\*\*\s*\[\[\*?user [^\]]+\]\]\s*$/iu.test(labels[0])&&['ko','ua'].includes(p.branch);
  if(!users.length||(!localized&&!users.some(a=>submitted.some(u=>key(u.name)===key(a.name)))))continue;
  p.authors=users;p.basis='sourceCredit';
 }
 for(const {url,originalAuthors,translators,credit} of records('live.ndjson')){
  const p=byUrl.get(url);
  if(!p)continue;
  if(!p.translators.length)p.translators=translators.filter(a=>valid(a.name));
  if(!p.authors.length)p.authors=originalAuthors.filter(a=>valid(a.name));
  if(p.authors.length&&p.basis==='missing')p.basis='liveCredit';
  const match=credit?.match(/Cite this page as:\s*"([^"]+)" by (.+?), from (?:the SCP Wiki|SCP International)\./i) || credit?.match(/"([^"]+)", Yazar: (.+?), SCP-TR Wiki/i);
  if(!match||!url.endsWith('/'+match[1].toLowerCase())&&!url.endsWith(':'+match[1].toLowerCase()))continue;
  const parts=match[2].split(/, rewritten by /i)[0].split(/,\s*(?:and )?|\s+and\s+/i);
  const authors=parts.filter(valid).map(name=>({name}));
  if(authors.length||byline(parts).status)citations[url]={authors,...byline(parts)};
 }
 const nativeUrls=new Set(board.nodes.filter(n=>n[8]===n[11]&&!/^scp-(?:[a-z]+-)?001(?:-[a-z]{2,3})?$/.test(n[4])).map(n=>n[6]));
 const {readByline}=require('./credit-byline');
 for(const {url,labels} of records('bylines.ndjson')){
  if(!labels.length||!nativeUrls.has(url))continue;
  const p=byUrl.get(url),local=pages.get(url);
  if(!p||!local||local.translationOf||citations[url])continue;
  const parsed=readByline(labels,new URL(url).pathname.slice(1),valid);
  if(!parsed)continue;
  const users=[...new Map(parsed.names.map(name=>[key(name),{name}])).values()];
  const submitted=roles(local,'SUBMITTER'),credited=roles(local,'AUTHOR');
  if(credited.length&&sig(credited)!==sig(users))continue;
  if(submitted.length&&!users.some(a=>submitted.some(u=>key(a.name)===key(u.name))))continue;
  if(parsed.kind==='parameter'&&!submitted.length&&!credited.length)continue;
  if(p.authors.length){
   const next=expandAuthors(p.authors,users);
   if(next!==p.authors){p.authors=next;p.coauthorEvidence={source:url,kind:parsed.kind}}
  }else{p.authors=users;p.basis='articleByline';p.sources=[url]}
 }
 const portfolios=new Map();
 for(const profile of [...records('portfolios-v2.ndjson'),...records('portfolios-extra.ndjson'),...records('portfolios-profile.ndjson')]){
  const k=(profile.branch||'cn')+':'+key(profile.person.name);
  if(portfolios.has(k)&&!profile.person.id)continue;
  if(portfolios.has(k)&&portfolios.get(k)?.person.id!==profile.person.id)portfolios.set(k,null);
  else portfolios.set(k,profile);
 }
 for(const node of board.nodes){
  const group=node[13].map(p=>byUrl.get(p[1])).filter(Boolean);
  if(!group.length)continue;
  const {primary,submitter,top,common}=resolveWork(node,group,pages,ru,citations,portfolios);
  if(primary&&submitter.length&&common){
   const check=checks[primary.branch]??={match:0,total:0};
   check.total++;if(sig(submitter)===sig(top[0].authors))check.match++;
  }
 }
 // Nordic namespaces can be standalone ledger nodes. Only resolve publisher-classified EN works.
 for(const node of board.nodes){
  if(node[8]!=='en')continue;
  for(const [,url] of node[13]){
   const row=byUrl.get(url);
   if(!row)continue;
   const match=/^https:\/\/scp-nd\.wikidot\.com\/(?:sv|da|no):(scp-\d+)$/.exec(url);
   if(!match||match[1]==='scp-001')continue;
   const original=byUrl.get('https://scp-wiki.wikidot.com/'+match[1]);
   if(original?.originalStatus){protect(row,original.url,{status:original.originalStatus,authors:original.authors});continue}
   if(row.authors.length)continue;
   if(!original?.authors.length||!['direct','licenseCitation','originalAuthor'].includes(original.basis))continue;
   row.authors=original.authors;row.sources=[original.url];row.basis='nordicOriginal';
  }
 }
 for(const p of rows){
  if(p.originalStatus&&(p.candidates?.length||p.basis==='originalUnavailable'&&p.authors.length))throw Error('Attribution conflict '+p.url);
 }
 if(blind)return rows;
 const {applyTranslators,profileIndex,enrich}=require('./credit-people');
 const {portfolioEvidence,applyPortfolio}=require('./translator-portfolios');
 const snapshot=require('./credit-snapshot');
 const evidence=snapshot(dir,'translation-list',portfolioEvidence(records('translator-portfolios.ndjson'),records('rendered-translations.ndjson')));
 const translatorLines=new Map(records('translator-lines.ndjson').map(r=>[r.url,r]));
 const additional=new Map(records('additional-translators.ndjson').map(r=>[r.url,r.lines]));
 const ruProfiles=new Map((fs.existsSync(dir+'/ru-avatars.json')?JSON.parse(fs.readFileSync(dir+'/ru-avatars.json')):[]).map(r=>[r.url,r.people]));
 const {readProof,applyProof}=require('./reviewed-credits');
 const proofs=snapshot(dir,'byline',readProof(dir));
 const profiles=profileIndex(records('profiles.ndjson'));
 for(const node of board.nodes){
  for(const [,url] of node[13]){
   const p=byUrl.get(url);
   if(!p||node[8]==='other'||site(p.branch)===node[8]||p.branch==='cs'&&node[8]==='sk'||node[8]==='nd')continue;
   applyTranslators(p,translatorLines.get(url),pages.get(url),valid,creditNames.get(url));
   applyPortfolio(p,pages.get(url),evidence);
   if(!p.translators.length&&!p.translatorStatus&&!proofs.get(url)?.name&&additional.has(url)){
    const names=require('./credit-people').additionalTranslators(additional.get(url),valid,pages.get(url)?.attributions);
    if(names.length){
     p.translators=names;
     p.translatorBasis='linkedTranslator';
    }
   }

  }
 }
 if(process.argv.includes('--baseline'))fs.writeFileSync(dir+'/v5-resolved.json',JSON.stringify(rows.map(({url,authors,translators})=>({url,authors,translators}))));
 for(const p of rows){
  applyProof(p,proofs.get(p.url));
  if(p.basis==='ruOriginal'){
   const people=ruProfiles.get(p.sources[0])||[];
   p.authors=p.authors.map(a=>{
    const matching=people.filter(u=>u.name===a.name&&Number.isSafeInteger(u.id));
    if(matching.length!==1)return a;
    const u=matching[0],result={...a,ruUserId:String(u.id)};
    if(/^\/local--files\/-\/users\/avatars\/[a-f0-9]+(?:\.64)?\.webp$/i.test(u.avatar||''))result.avatarUrl='https://scpfoundation.net'+u.avatar;
    return result;
   });
  }else p.authors=p.authors.map(a=>enrich(a,profiles));
  p.translators=p.translators.map(a=>enrich(a,profiles));
 }
 const report=['branch,total,direct,credited,percent,submitterOnly,includingCandidatesPercent,missing,translator,explicitUnknown,eligiblePercent'];
 for(const [branch,list] of Object.entries({...Object.groupBy(rows,p=>p.branch),ALL:rows})){
  const count=fn=>list.filter(fn).length,n=list.length,c=count(p=>p.authors.length),s=count(p=>p.candidates?.length);
  const excluded=count(p=>p.basis==='originalUnavailable');
  report.push([branch,n,count(p=>p.basis==='direct'),c,(100*c/n).toFixed(2),s,(100*(s+c)/n).toFixed(2),n-c-s-excluded,count(p=>p.translators.length),excluded,n>excluded?(100*c/(n-excluded)).toFixed(2):''].join(','));
 }
 console.log(report.join('\n'),checks);
 fs.writeFileSync(dir+'/resolved.json',JSON.stringify(rows));
 fs.writeFileSync(dir+'/summary.csv',report.join('\n')+'\n');
 fs.writeFileSync(dir+'/agreement.json',JSON.stringify(checks,null,2));
}
if(require.main===module)build(path.resolve(process.argv[2]));
module.exports={resolveWork,valid,build,expandAuthors,linkedByline};
