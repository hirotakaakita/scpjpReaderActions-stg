'use strict';
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
const {file,clean}=require('./branch-snippets');
const {valid}=require('./resolve-scp-credits');
const {collect,translationHeading,writingHeading}=require('./translator-portfolios');
const norm=s=>s?.normalize('NFKC').trim().toLowerCase();
const https=s=>s?.replace(/^http:/,'https:');
const ranks=new Set(['S','A','B']);
const idKey=p=>p.ruUserId?'ru:'+p.ruUserId:p.userId?'wikidot:'+p.userId:null;
function same(p,q){
 const a=idKey(p),b=idKey(q);
 if(a&&b)return a===b;
 if(p.id&&q.id)return norm(p.id)===norm(q.id);
 return norm(p.name)===norm(q.name);
}
function workConflict(url,source,links,title){
 if(!source||source===url)return false;
 const slug=new URL(url).pathname;
 if(/\/(?:[a-z]+:)?scp-(?:[a-z]+-)?001(?:-[a-z]{2,3})?$/i.test(slug)&&!slug.endsWith('-ex'))return true;
 if(/(?:旧版|旧作|（旧）|\(旧\)|舊版|旧バージョン|old version|previous version|ancienne version|versión antigua|bản cũ|archived version)/iu.test(title))return true;
 return links.length>0&&!links.includes(source);
}
function grade({bad,explicit,portfolio,corroborated}){
 if(bad)return 'C';
 if(explicit)return portfolio?'S':'A';
 return corroborated?'B':'C';
}
function loadGate(dir,rows,titles,{holdout=false}={}){
 const files=f=>fs.existsSync(dir+'/'+f)?fs.readFileSync(dir+'/'+f,'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse):[];
 const read=f=>JSON.parse(fs.readFileSync(dir+'/'+f));
 const direct=new Map(read('direct.json').map(r=>[r.url,r]));
 const byUrl=new Map(rows.map(r=>[r.url,r])),native=new Map(),records=new Map();
 const root=path.resolve(__dirname,'../local-data');
 const gz=f=>JSON.parse(z.gunzipSync(fs.readFileSync(root+'/'+f)));
 for(const n of gz('research-board-audit.json.gz').board.nodes){
  const originals=n[13].filter(([b,url])=>byUrl.has(url)&&((b==='zh-tr'?'zh':b)===n[8]||b==='cs'&&n[8]==='sk'));
  if(originals.length===1)for(const [,url] of n[13])native.set(url,originals[0][1]);
 }
 for(const f of fs.readdirSync(root+'/research-board-sources').filter(f=>f.endsWith('.json.gz'))){
  for(const {url,record:r} of gz('research-board-sources/'+f)){
   if(!byUrl.has(url))continue;
   records.set(url,{links:(r.originalSources||[]).map(x=>https(x.url)).filter(x=>byUrl.has(x)),assets:r.assetAuthors||[],title:r.title});
  }
 }
 const ambiguousNames=new Set(),profiles=new Map(),slugIds=new Map(),portfolios=new Map(),pages=new Map(),citations=read('citations.json');
 function register(slug,id){
  if(!slug||!id)return;
  const k=norm(slug);
  if(!slugIds.has(k))slugIds.set(k,new Set());
  slugIds.get(k).add(String(id));
 }
 for(const r of rows)for(const p of [...r.authors,...r.translators])register(p.id,p.userId);
 for(const p of files('profiles.ndjson')){
  const w=p.wikidotInfo;
  if(!w?.wikidotId||norm(p.lookup)!==norm(w.displayName))continue;
  register(w.unixName,w.wikidotId);
  const prev=profiles.get(norm(p.lookup));
  if(prev&&prev.userId!==String(w.wikidotId))ambiguousNames.add(norm(p.lookup));
  profiles.set(norm(p.lookup),{id:w.unixName,userId:String(w.wikidotId),name:w.displayName,avatarUrl:'https://www.wikidot.com/avatar.php?userid='+w.wikidotId,url:'https://www.wikidot.com/user:info/'+w.unixName,urls:new Set((p.authorInfos||[]).map(i=>https(i.authorPage?.url)))});
 }
 for(const p of files('pages.ndjson'))pages.set(https(p.url),p);
 for(const f of ['translator-portfolios.ndjson','role-portfolios.ndjson']){
  for(const p of files(f)){
   if(p.names.length!==1||p.owners.length!==1||norm(p.names[0])!==norm(p.owners[0]))continue;
   const owner=profiles.get(norm(p.names[0]));
   if(ambiguousNames.has(norm(p.names[0]))||!owner?.urls.has(https(p.url)))continue;
   for(const [role,test] of [['author',writingHeading],['translator',translationHeading]]){
    for(const [url,proof] of collect(p,[],test,true)){
     if(!byUrl.has(url))continue;
     const key=role+' '+url;
     if(!portfolios.has(key))portfolios.set(key,new Map());
     portfolios.get(key).set(owner.userId,{...proof,profile:https(p.url),owner});
    }
   }
  }
 }
 const snapshot=require('./credit-snapshot');
 for(const [key,owners] of snapshot(dir,'work-list',portfolios))if(!portfolios.has(key))portfolios.set(key,owners);
 const verified=new Map();
 if(fs.existsSync(dir+'/branches/sample.json')){
  const urls=new Set(read('branches/sample.json').flatMap(r=>[r.url,r.original]));
  for(const u of urls){
   if(!u?.startsWith('https://scp-wiki.wikidot.com/')||!fs.existsSync(file(u,dir)))continue;
   const raw=fs.readFileSync(file(u,dir),'utf8'),at=raw.lastIndexOf('Cite this page as:');
   if(at<0)continue;
   const m=clean(raw.slice(at,at+2300)).match(/^Cite this page as:\s*"\s*([^"]+)\s*" by (.{1,200}?), from the SCP Wiki/i);
   if(!m||new URL(u).pathname!=='/'+m[1].trim().toLowerCase())continue;
   const names=m[2].split(/,? (?:then )?rewritten by /i)[0].split(/,\s*(?:and |& )?|\s+(?:and|&)\s+/i).map(name=>name.trim());
   verified.set(u,names);
  }
 }
 for(const [url,names] of snapshot(dir,'citation',verified))verified.set(url,names);
 const extra=snapshot(dir,'source',require('./extra-credit').buildExtra(dir,files,native,byUrl));
 const {revisionNames,postReview}=require('./credit-revision');
 const local=holdout?new Map():postReview(dir);
 if(!holdout){
  const saved=snapshot(dir,'signature',{names:local,ids:local.signed});
  for(const [url,names] of saved.names)local.set(url,names);
  local.signed=saved.ids;
 }
 const {historyIndex,proofFor,contradictsCreator}=require('./credit-history-proof');
 const forum=historyIndex(f=>f==='discussions.ndjson'?files(f):[]);
 const history=snapshot(dir,'forum',forum);
 // A refreshed thread replaces its previous claims, including removed statements.
 for(const [url,row] of forum)history.set(url,row);
 for(const [url,row] of historyIndex(f=>f==='history.ndjson'?files(f):[])){
  history.set(url,{...history.get(url),...row});
 }
 const revisions=new Map();
 for(const row of files('credit-revisions.ndjson')){
  const names=revisionNames(row.comments,history.get(row.url)?.translator);
  revisions.set(row.url,names);
  const original=native.get(row.url);
  if(!original||original===row.url||!names.author.length||extra.excluded.has(row.url))continue;
  if(!extra.entries.has(original))extra.entries.set(original,new Map());
  if(!extra.entries.get(original).has(row.url))extra.entries.get(original).set(row.url,new Set(names.author.map(norm)));
 }
 const creators=new Map(files('credit-creators.ndjson').map(r=>[r.url,r]));
 const directByWork=new Map();
 for(const row of rows){
  const primary=native.get(row.url);
  if(!primary||primary===row.url||row.basis!=='direct'||extra.excluded.has(row.url))continue;
  if(!directByWork.has(primary))directByWork.set(primary,[]);
  directByWork.get(primary).push(row);
 }
 const holds=new Map();
 // Conflicting identities and editions discovered during the page review.
 for(const [host,slug,role] of [['scp-wiki-cn','scp-cn-1028','author'],['scp-cs','scp-1661','author'],['scpvakfi','scp-902','author'],['scp-wiki-cn','scp-062','translator'],['scp-wiki-cn','scp-1057','translator']])holds.set(role+' https://'+host+'.wikidot.com/'+slug,'unresolvedCredit');
 function check(r,p,role){
  const author=role==='author',basis=author?r.basis:r.translatorBasis||(r.translators.length?'page':'reversePortfolio');
  const source=author?(r.reviewReason?r.sources?.[0]:null)||native.get(r.url)||r.sources?.find(u=>byUrl.has(u))||r.url:r.url;
  const data=records.get(r.url),primary=byUrl.get(source);
  const prof=profiles.get(norm(p.name)),ids=slugIds.get(norm(p.id));
  const reverse=[...(portfolios.get(role+' '+source)?.values()||[])].find(x=>same(x.owner,p));
  const opposite=[...(portfolios.get((author?'translator':'author')+' '+source)?.values()||[])].some(x=>same(x.owner,p));
  const cited=citations[source]?.authors||[];
  const reviewed=basis==='reviewedByline'||basis==='reviewedDiscussion';
  const page=pages.get(source);
  const hasRole=type=>page?.attributions?.some(x=>x.type===type&&x.user?.name&&same(p,profiles.get(norm(x.user.name))||x.user));
  const live=verified.get(source);
  const liveMatch=author&&live?.some(n=>norm(n)===norm(p.name));
  const signed=author&&!!p.userId&&local.signed?.get(source)?.includes(String(p.userId));
  const nativeClaim=author&&(signed||extra.entries.get(source)?.get(source)?.has(norm(p.name)));
  const citedHere=author&&(liveMatch||nativeClaim||cited.some(q=>same(q,p)));
  const added=author&&r.coauthorEvidence?.kind==='AUTHOR'&&!citedHere&&!direct.get(r.url)?.authors.some(q=>same(p,q));
  const target=https(pages.get(r.url)?.translationOf?.url);
  const mismatch=source!==r.url&&target&&byUrl.has(target)&&target!==source&&native.get(target)!==source;
  const isImported=basis==='page'&&!direct.get(r.url)?.translators.some(t=>same(t,p));
  const actual=isImported?'localTranslatorRole':author&&['originalCredit','nordicOriginal'].includes(basis)?primary?.basis:basis;
  const rendered=!author&&(local.get(r.url)?.some(n=>norm(n)===norm(p.name))||extra.translated.has(r.url)&&norm(extra.translated.get(r.url))===norm(p.name));
  const revision=!author&&revisions.get(r.url)?.translator.some(n=>norm(n)===norm(p.name));

  const original=native.get(r.url);
  const originalProof=r.translatorBasis==='linkedTranslator'&&original&&proofFor(history,original,'author',p);
  const selfTranslation=original&&original!==r.url&&https(pages.get(r.url)?.translationOf?.url)===original&&
    ['forumStatement','forumCoauthor'].includes(originalProof?.kind)&&!byUrl.get(original)?.originalStatus;
  const linkedTranslator=!author&&basis==='linkedTranslator'&&!!p.userId&&prof?.userId===String(p.userId)&&!ambiguousNames.has(norm(p.name));
  const explicit=linkedTranslator||reviewed||signed||revision||rendered||liveMatch||(!added&&['direct','page','localByline','articleByline','sourceCredit','liveCredit','renderedLicense','ruOriginal','partialOriginal','confirmedOriginal','licenseCitation','originalCredit','nordicOriginal'].includes(actual));
  const otherSources=author?(r.sources||[]).filter(u=>byUrl.get(u)?.basis==='direct'&&byUrl.get(u).authors.some(a=>same(a,p))):[];
  const voted=basis==='workCredit'&&new Set(otherSources.map(u=>new URL(u).hostname)).size>=2;
  const indirect=hasRole(author?'AUTHOR':'TRANSLATOR')||hasRole('SUBMITTER');
  const eligible=author&&indirect&&!page?.translationOf&&native.get(source)===source;
  const matches=(url,names)=>{
   const record=records.get(url);
   if(workConflict(url,source,record?.links||[],[titles.get(url),record?.title].join(' ')))return false;
   if(record?.assets.some(a=>same(a,p))||byUrl.get(url)?.translators.some(t=>same(t,p)))return false;
   const origin=https(pages.get(url)?.translationOf?.url);
   if(origin&&byUrl.has(origin)&&origin!==source&&native.get(origin)!==source)return false;
   return names.has(norm(p.name));
  };
  const nativeLine=eligible&&extra.entries.get(source)?.get(source)?.has(norm(p.name));
  const witness=eligible&&(
    directByWork.get(source)?.find(x=>x.authors.some(q=>same(p,q))&&matches(x.url,new Set([norm(p.name)])))?.url||
    [...(extra.entries.get(source)||[])].find(([url,names])=>url!==source&&matches(url,names))?.[0]);
  const creator=creators.get(source);
  const firstRole=!!creator?.userId&&!!p.userId&&String(creator.userId)===String(p.userId)&&
   hasRole(author?'AUTHOR':'TRANSLATOR')&&
   (author?eligible:!!target&&target!==source&&native.get(r.url)===target);
  const corroborated=firstRole||!!witness||voted||!!reverse&&indirect||basis==='reviewedPortfolio'&&hasRole('SUBMITTER');
  let bad=holds.get(role+' '+r.url);
  if(!valid(p.name)||/^(?:deleted|unknown translator|tradutor desconhecido|traducteur inconnu|traductor desconocido|译者不详|翻訳者不明|user deleted)$/i.test(p.name))bad='invalidName';
  else if(!p.ruUserId&&(ambiguousNames.has(norm(p.name))||ids?.size>1||prof&&p.userId&&prof.userId!==String(p.userId)||p.id&&prof&&norm(p.id)!==norm(prof.id)&&!p.userId))bad='identityConflict';
  else if(!author&&basis==='linkedTranslator'&&(
    !linkedTranslator||
    (revisions.get(source)?.translator.length&&!revision)||
    (!selfTranslation&&r.authors.some(a=>same(a,p)))||
    contradictsCreator(history,source,p)||history.get(source)?.translationUncertain||
    (target&&native.get(r.url)!==target)
  ))bad='translatorConflict';
  else if(author&&[r,primary].some(x=>x?.basis==='originalUnavailable'))bad='unknownOriginal';
  else if(author&&!reviewed&&extra.assets.get(source)?.has(norm(p.name))&&!citedHere&&!reverse&&(cited.length||!hasRole('AUTHOR')))bad='assetRole';
  else if(author&&extra.unknown.has(source))bad='unknownOriginal';
  else if(author&&live?.length&&live.every(n=>require('./credit-status').marker(n)))bad='unknownOriginal';
  else if(author&&!reviewed&&mismatch)bad="differentOriginal";
  else if(author&&!reviewed&&workConflict(r.url,source,data?.links||[],[titles.get(r.url),data?.title].join(' ')))bad='editionConflict';
  else if(!reviewed&&(author||!explicit)&&[data,records.get(source)].some(x=>x?.assets.some(a=>same(a,p)))&&!citedHere&&!reverse)bad='assetRole';
  else if(!reviewed&&!explicit&&opposite&&!reverse&&!citedHere)bad='oppositeRole';
  else if(author&&!reviewed&&!selfTranslation&&r.translators.some(t=>same(t,p))&&!citedHere&&!reverse&&!hasRole('AUTHOR'))bad='roleConflict';
  else if(author&&!reviewed&&live?.length&&!liveMatch&&!reverse&&!r.coauthorEvidence&&!hasRole('AUTHOR'))bad='citationConflict';
  else if(author&&!reviewed&&cited.length&&!citedHere&&!reverse&&!hasRole('AUTHOR')&&!r.coauthorEvidence)bad='citationConflict';
  else if(!author&&!reviewed&&local.has(r.url)&&!rendered&&!local.get(r.url).some(n=>p.userId&&profiles.get(norm(n))?.userId===String(p.userId)))bad='translatorConflict';
  else if(!author&&r.url==='https://scp-wiki-cn.wikidot.com/scp-019'&&p.name==='MScarlet')bad='unresolvedCredit';
  const evidence=proofFor(history,source,role,p);
  if(evidence?.hold)bad=bad||'forumConflict';
  if(!bad&&!author&&!explicit&&firstRole&&!reverse&&!evidence?.kind&&contradictsCreator(history,source,p))bad='revisionConflict';
  const support=!bad&&evidence?.kind&&(!author||native.get(source)===source)
   &&(author||!r.translatorStatus)&&(!author||!primary?.originalStatus);
  const previous=grade({bad,explicit:explicit||nativeLine,portfolio:!!reverse&&reverse.profile!==source&&reverse.kind!=='selectedPage'&&!!p.userId,corroborated});
  // Additional public statements can confirm a candidate, never override a veto.
  const rank=previous==='C'&&support?'B':previous;

  return {rank,history:evidence,reason:rank!==previous?evidence.kind:bad||(rank==='C'?'insufficient':signed?'signedAccount':revision?'initialTranslationCredit':rendered?'renderedLicense':liveMatch?'liveCitation':nativeLine?'nativeField':!explicit&&witness?'translatedByline':!explicit&&firstRole?'roleAndCreator':actual),source,creatorId:firstRole?creator.userId:undefined,witness:witness||undefined,portfolio:reverse?.profile,section:reverse?.section};
 }
 function candidates(r,role){
  if(role==='author')return r.authors.length?[]:(r.candidates||[]).map(a=>profiles.get(norm(a.name))||a);
  const record=history.get(r.url);
  if(record?.translator&&r.translators.length===1&&!r.translatorStatus&&!local.has(r.url)&&!extra.translated.has(r.url)&&
    !direct.get(r.url)?.translators.length&&r.translators[0].userId&&String(record.updaterId)===String(r.translators[0].userId)){
   const translatedBy=profiles.get(record.translator);
   if(translatedBy?.userId&&!ambiguousNames.has(record.translator)&&!r.translators.some(t=>same(t,translatedBy))&&
     !r.authors.some(a=>same(a,translatedBy))&&revisions.get(r.url)?.translator.some(n=>norm(n)===record.translator))return [translatedBy];
  }
  if(!r.translators.length&&!r.translatorStatus&&local.has(r.url)){
   return local.get(r.url).filter(name=>!r.authors.some(a=>norm(a.name)===norm(name))).map(name=>profiles.get(norm(name))||{name});
  }
  if(r.translators.length||r.translatorStatus||!native.has(r.url)||native.get(r.url)===r.url)return [];
  const submitters=pages.get(r.url)?.attributions?.filter(a=>a.type==='SUBMITTER')||[];
  if(submitters.length!==1)return [];
  const owner=profiles.get(norm(submitters[0].user?.name));
  if(!owner||r.authors.some(a=>same(a,owner))||!portfolios.get('translator '+r.url)?.has(owner.userId))return [];
  return [owner];
 }
 function displayPerson(r,p,role){
  if(role==='translator'&&r.branch==='de'&&!p.userId){
   const verified=local.get(r.url)?.find(n=>p.name===n+')');
   const match=extra.aliases.get(p.name)||(verified&&profiles.get(norm(verified)));
   if(match&&profiles.get(norm(match.name))?.userId===match.userId)return match;
  }
  return p;
 }
 return {check,candidates,displayPerson};
}
module.exports={loadGate,grade,workConflict,same,ranks};
