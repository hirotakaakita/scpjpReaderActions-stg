'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict');
const input=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
const master=JSON.parse(fs.readFileSync(path.join(input,'people-master.json')));
assert.equal(master.version,2);
fs.mkdirSync(out,{recursive:true});
const persons=new Map(master.people.map(p=>[p.id,p]));
for(const [branch,rows] of Object.entries(Object.groupBy(master.articles,r=>r.branch))){
 const people={},articles={};
 for(const r of rows){
  const url=new URL(r.url),key=url.host+url.pathname;
  const entry={title:r.title,author:{},translator:{}};
  if(r.originalStatus)entry.status=r.originalStatus;
  for(const role of ['author','translator'])for(const id of r[role+'Ids']){
   const rank=r.confidence[role][id];
   assert(['S','A','B'].includes(rank));
   const p=persons.get(id);
   people[id]=[p.name,p.avatarUrl];
   entry[role][id]=rank;
  }
  assert(!articles[key]);articles[key]=entry;
 }
 fs.writeFileSync(path.join(out,branch+'.json.gz'),z.gzipSync(JSON.stringify({people,articles}),{level:9}));
}
const hosts={};
for(const r of master.articles){
 const u=new URL(r.url),key=u.host==='scp-nd.wikidot.com'?u.host+'/'+u.pathname.slice(1).split(':')[0]:u.host;
 assert(!hosts[key]||hosts[key]===r.branch,key);hosts[key]=r.branch;
}
fs.writeFileSync(path.join(out,'hosts.json'),JSON.stringify(hosts));
