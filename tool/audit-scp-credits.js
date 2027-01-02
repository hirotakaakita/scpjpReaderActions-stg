'use strict';
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
const {LANGUAGES}=require('../languages');
const {publisherOriginTags,publisherDefaultOrigin}=require('../catalog-origin');
const dir=path.resolve(__dirname,'../local-data'), cache=dir+'/research-board-sources';
const records=new Map(),groups=new Map(),rows=[];
for(const f of fs.readdirSync(cache).filter(f=>f.endsWith('.json.gz'))){
 for(const {url,record:r} of JSON.parse(z.gunzipSync(fs.readFileSync(cache+'/'+f)))){
  records.set(url,{tags:r.tags,originalSources:r.originalSources,translations:r.translations,
   authors:r.originalAuthors||[],translators:r.translators||[],version:r.authorCreditVersion});
 }
}
for(const branch of Object.keys(LANGUAGES)){
 const urls=new Set(require(dir+'/'+branch+'/scp-data.json').data.filter(a=>a.contentType==='scp'&&a.urlJP).map(a=>a.urlJP.replace(/^http:/,'https:')));
 for(const url of urls){
  const r=records.get(url), row={branch,url,found:!!r,authors:r?.authors||[],translators:r?.translators||[]};
  rows.push(row);
  if(!r)continue;
  const {origins,unsupported,conflicts}=publisherOriginTags(url,r);
  if(unsupported.length||conflicts.length||origins.length>1)continue;
  const origin=origins[0]||publisherDefaultOrigin(url,r)?.branch;
  const slug=new URL(url).pathname;
  if(!origin||!/^\/scp-(?:[a-z]{2,5}-)?\d+(?:-[a-z]{2,5})?$/.test(slug)||/\b0*1(?:-|$)/.test(slug))continue;
  const key=origin+slug;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
  row.native=origin===(branch==='zh-tr'?'zh':branch);
  row.reliable=r.version>=2;
 }
}
for(const group of groups.values()){
 const evidence=group.filter(p=>p.reliable&&p.authors.length);
 const sets=new Set(evidence.map(p=>p.authors.map(a=>a.id).sort().join('|')));
 if(sets.size!==1||(!evidence.some(p=>p.native)&&new Set(evidence.map(p=>p.branch)).size<2))continue;
 for(const p of group)if(!p.authors.length){
  p.candidate=evidence[0].authors;
  p.sources=evidence.map(p=>p.url);
 }
}
const summary=['branch,scp,cached,author,additionalCandidates,translator,withAvatar'];
for(const branch of [...Object.keys(LANGUAGES),'ALL']){
 const list=rows.filter(p=>branch==='ALL'||p.branch===branch);
 const count=fn=>list.filter(fn).length;
 summary.push([branch,list.length,count(p=>p.found),count(p=>p.authors.length),count(p=>p.candidate),count(p=>p.translators.length),count(p=>[...p.authors,...p.translators].some(a=>a.avatarUrl))].join(','));
}
console.log(summary.join('\n'));
if(process.argv[2]){
 fs.mkdirSync(process.argv[2],{recursive:true});
 fs.writeFileSync(path.join(process.argv[2],'direct.json'),JSON.stringify(rows.map(({branch,url,authors,translators})=>({branch,url,authors,translators}))));
 fs.writeFileSync(path.join(process.argv[2],'coverage.csv'),summary.join('\n')+'\n');
 fs.writeFileSync(path.join(process.argv[2],'candidates.json'),JSON.stringify(rows.filter(p=>p.candidate),null,2));
}
