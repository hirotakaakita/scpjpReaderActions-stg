'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const seed=path.join(__dirname,'credit-seed');
const files=['citations.json','ru-avatars.json','live.ndjson','portfolios-v2.ndjson','portfolios-profile.ndjson','portfolios-extra.ndjson'];
function prepare(dir,capture=false){
 const reviewed=path.join(dir,'reviewed');
 fs.mkdirSync(capture?seed:dir,{recursive:true});
 for(const file of files){
  const packed=path.join(seed,file+'.gz'),raw=path.join(dir,file);
  if(capture)fs.writeFileSync(packed,z.gzipSync(fs.readFileSync(raw),{level:9}));
  else fs.writeFileSync(raw,z.gunzipSync(fs.readFileSync(packed)));
 }
 const targets=path.join(seed,'history-targets.json.gz');
 if(capture){
  const rows=fs.readFileSync(path.join(dir,'before-history.ndjson'),'utf8').trim().split('\n').map(JSON.parse);
  const urls=[...new Set(rows.filter(r=>r.rank==='C'||r.reason==='roleAndCreator').map(r=>r.source).filter(u=>u.includes('.wikidot.com/')))];
  fs.writeFileSync(targets,z.gzipSync(JSON.stringify(urls)));
 }else fs.writeFileSync(path.join(dir,'history-targets.json'),z.gunzipSync(fs.readFileSync(targets)));
 const archive=path.join(seed,'reviewed');
 fs.cpSync(capture?reviewed:archive,capture?archive:reviewed,{recursive:true});
}
if(require.main===module)prepare(path.resolve(process.argv[2]),process.argv.includes('--capture'));
module.exports=prepare;
