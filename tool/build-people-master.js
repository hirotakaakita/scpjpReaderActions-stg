'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]),read=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const rows=read('resolved.json'),before=new Map(read('v5-resolved.json').map(r=>[r.url,r]));
const people=new Map(),articles=[],titles=new Map(),branches=[...new Set(rows.map(p=>p.branch))];
for(const b of branches){
 const items=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../local-data',b,'scp-data.json'))).data;
 for(const p of items)if(p.urlJP)titles.set(p.urlJP.replace(/^http:/,'https:'),p.titleJP||'');
}
const {loadGate,ranks}=require('./credit-confidence');
const gate=loadGate(dir,rows,titles,{holdout:process.argv.includes("--holdout")}),audit=[];
const slugIds=new Map();
for(const r of rows)for(const p of [...r.authors,...r.translators]){
 if(!p.id||!p.userId)continue;
 const k=p.id.toLowerCase();
 if(!slugIds.has(k))slugIds.set(k,new Set());
 slugIds.get(k).add(String(p.userId));
}
function identity(p,r,role){
 if(p.ruUserId)return 'ru:'+p.ruUserId;
 if(p.userId)return 'wikidot:'+p.userId;
 if(p.id){
  const k=p.id.toLowerCase(),s=slugIds.get(k);
  return s?.size===1?'wikidot:'+Array.from(s)[0]:'profile:'+k;
 }
 // Unverified names are scoped to the source site; identity is provisional.
 const origin=p.name.startsWith('wd:')?'scpfoundation.net':new URL(role==='author'&&r.sources?.length===1?r.sources[0]:r.url).hostname;
 return 'name:'+origin+':'+encodeURIComponent(p.name.trim().toLowerCase());
}
function add(p,r,role,index){
 const id=identity(p,r,role);
 if(!people.has(id))people.set(id,{id,name:p.name,aliases:[],profileUrl:null,avatarUrl:null,author:[],translator:[],review:[]});
 const user=people.get(id);
 if(p.name!==user.name&&!user.aliases.includes(p.name))user.aliases.push(p.name);
 if(p.avatarUrl)user.avatarUrl=p.avatarUrl;
 if(p.url&&/^https?:\/\/www\.wikidot\.com\/user:info\//.test(p.url))user.profileUrl=p.url.replace('http:','https:');
 if(user[role].at(-1)!==index)user[role].push(index);
 return id;
}
for(const r of rows){
 const old=before.get(r.url);
 assert(old);
 const expected=old.authors.filter(a=>a.name!=='&');
 const removed=expected.filter(a=>!r.authors.some(b=>a.name===b.name));
 if(r.reviewReason){
  const proof=require('./confirmed-credits.json').find(x=>x.url===r.url&&x.authors);
  assert(!r.originalStatus&&proof&&proof.authors.length&&proof.reason===r.reviewReason);
  assert.deepEqual(expected.map(a=>a.name),proof.before);
  assert.deepEqual(r.authors.map(a=>a.name),proof.authors);
 }else if(removed.length&&r.assetCorrection){
  assert.equal(r.assetCorrection.source,r.url);
  assert(r.authors.some(a=>a.name===r.assetCorrection.writer));
  assert.deepEqual(removed.map(a=>a.name),[r.assetCorrection.name]);
 }else if(removed.length){
  assert.equal(r.basis,'licenseCitation');
  assert(removed.every(a=>a.id&&r.translators.some(t=>t.id===a.id)));
  assert(r.authors.length>0);
 }
 if(!r.reviewReason)assert.deepEqual(r.authors.map(p=>p.name),expected.filter(a=>!removed.includes(a)).map(p=>p.name));
 for(const t of old.translators)assert(r.translators.some(a=>a.name===t.name));
 const i=articles.length;
 const article={branch:r.branch,url:r.url,title:titles.get(r.url)||'',authorBasis:r.basis,translatorBasis:r.translatorBasis||'page',authorIds:[],translatorIds:[],confidence:{author:{},translator:{}}};
 for(const role of ['author','translator']){
  const list=[...(role==='author'?r.authors:r.translators),...gate.candidates(r,role)];
  for(const raw of list){
   const p=gate.displayPerson(r,raw,role);
   const proof=gate.check(r,p,role),id=identity(p,r,role);
   audit.push({url:r.url,branch:r.branch,role,id,name:p.name,...proof});
   if(!ranks.has(proof.rank))continue;
   if(proof.history?.kind&&proof.reason===proof.history.kind){
    article.support??={author:{},translator:{}};
    article.support[role][id]=proof.history;
   }
   if(role==='translator'&&['renderedLicense','initialTranslationCredit'].includes(proof.reason)){
    article.translatorBasis=proof.reason;
    article.translatorEvidence={source:r.url};
   }else if(proof.portfolio&&!r[role+'s'].length){
    article[role+'Basis']='reversePortfolio';
    if(role==='translator')article.translatorEvidence={profile:proof.portfolio,section:proof.section};
    else article.authorSources=[proof.portfolio,proof.source];
   }
   const ids=article[role+'Ids'];
   if(!ids.includes(id))ids.push(add(p,r,role,i));
   article.confidence[role][id]=proof.rank;
  }
 }
 if(!article.authorIds.length&&!article.translatorIds.length&&!r.originalStatus)continue;
 if(r.reviewReason)article.reviewReason=r.reviewReason;
 if(r.sources&&r.authors.length)article.authorSources=r.sources;
 if(r.translatorEvidence)article.translatorEvidence=r.translatorEvidence;
 if(r.previousAuthors?.length)article.revised=true;
 if(r.originalStatus)article.originalStatus=r.originalStatus;
 articles.push(article);
}
const users=[...people.values()];
for(const u of users){
 if(u.id.startsWith('name:'))u.review.push('名前のみ');
 if(u.aliases.length)u.review.push('別表記');
 if(!u.avatarUrl)u.review.push('画像URLなし');
 if(u.name.startsWith('wd:deleted-'))u.review.push('退会済み');
 if(u.translator.some(i=>articles[i].authorIds.includes(u.id)))u.review.push('同じ記事で両役');
}
users.sort((a,b)=>b.author.length+b.translator.length-a.author.length-a.translator.length||a.name.localeCompare(b.name));
const data={version:2,branches,people:users,articles};
const write=(f,t)=>fs.writeFileSync(path.join(dir,f),t);
const json=JSON.stringify(data);
write('people-master.json',json);
write('credit-evidence.ndjson',audit.map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log(Object.entries(Object.groupBy(audit,x=>x.rank==='C'?x.reason:x.rank)).map(([k,v])=>[k,v.length]));
console.log('published articles',articles.filter(x=>x.authorIds.length).length,articles.filter(x=>x.translatorIds.length).length);

const cell=v=>{const s=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'};
const table=[['人物キー','表示名','別表記','著者記事数','翻訳記事数','支部','プロフィール','画像URL','確認項目']];
for(const u of users)table.push([u.id,u.name,u.aliases.join(' / '),u.author.length,u.translator.length,[...new Set([...u.author,...u.translator].map(i=>articles[i].branch))].sort().join(' '),u.profileUrl,u.avatarUrl,u.review.join(' / ')]);
write('people-master.csv','\ufeff'+table.map(r=>r.map(cell).join(',')).join('\r\n'));
const template=path.join(__dirname,'people-review.html');
if(fs.existsSync(template))write('people-review.html',fs.readFileSync(template,'utf8').replace('/*DATA*/',()=>json.replace(/</g,'\\u003c')));
console.log({total:users.length,authors:users.filter(p=>p.author.length).length,translators:users.filter(p=>p.translator.length).length,both:users.filter(p=>p.author.length&&p.translator.length).length,images:users.filter(p=>p.avatarUrl).length,provisional:users.filter(p=>p.id.startsWith('name:')).length,articles:articles.length});
