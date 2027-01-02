'use strict';
// Preserve derived evidence (not page HTML or full discussion threads) for clean CI runners.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
function snapshot(dir,name,value){
 const file=path.join(dir,'reviewed',name+'.json.gz');
 if(process.env.CAPTURE_CREDIT_PROOFS==='1'){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const json=JSON.stringify(value,(_,v)=>v instanceof Map?{$map:[...v]}:v instanceof Set?{$set:[...v]}:v);
  fs.writeFileSync(file,z.gzipSync(json,{level:9}));
 }else if(fs.existsSync(file)){
  return JSON.parse(z.gunzipSync(fs.readFileSync(file)),(_,v)=>v?.$map?new Map(v.$map):v?.$set?new Set(v.$set):v);
 }
 return value;
}
module.exports=snapshot;
