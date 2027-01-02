'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const dir=path.resolve(process.argv[2]);
const replay=process.argv[3]&&path.resolve(process.argv[3]);
const file=name=>path.join(dir,name);
const read=name=>JSON.parse(fs.readFileSync(file(name)));
const lines=name=>fs.readFileSync(file(name),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
function run(name,...args){
 console.log('Running',name);
 execFileSync(process.execPath,[path.join(__dirname,name+'.js'),...args],{
  stdio:'inherit',env:{...process.env,CREDIT_DIR:dir,CREDIT_BRANCH_LIMIT:'100000',CAPTURE_CREDIT_PROOFS:'0'}
 });
}
assert(!fs.existsSync(dir)||!fs.readdirSync(dir).length,'Use an empty output directory');
require('./credit-seed')(dir);
run('audit-scp-credits',dir);
if(replay){
 for(const key of ['pages','profiles','bylines','source-labels','translator-lines','additional-translators','credit-creators','credit-revisions','history','discussions']){
  const name=key+'.ndjson';
  fs.copyFileSync(path.join(replay,name),file(name));
 }
}else{
 run('fetch-credit-pages',dir);
 run('resolve-scp-credits',dir);
 run('fetch-credit-labels',dir);
 run('fetch-credit-bylines',dir);
 run('fetch-translator-lines',dir);
 run('fetch-translator-lines',dir,'--additional');
 run('resolve-scp-credits',dir);
 run('fetch-credit-profiles',dir);
 run('resolve-scp-credits',dir,'--baseline');
 run('build-people-master',dir);
 fs.copyFileSync(file('credit-evidence.ndjson'),file('preboost-credit-evidence.ndjson'));
 run('collect-credit-creators');
 run('collect-cn-credit-comments');
 fs.copyFileSync(file('credit-evidence.ndjson'),file('before-history.ndjson'));
 fs.appendFileSync(file('before-history.ndjson'),read('history-targets.json').map(source=>JSON.stringify({source,rank:'C'})).join('\n')+'\n');
 run('collect-credit-history');
 run('collect-credit-discussions','30');
}
const history=new Set(lines('history.ndjson').map(x=>x.url));
const required=read('history-targets.json');
assert(required.filter(url=>history.has(url)).length>=required.length*.97,'History incomplete');
assert(lines('pages.ndjson').length>read('direct.json').length*.8,'Crom coverage dropped');
run('resolve-scp-credits',dir,'--baseline');
run('build-people-master',dir);
run('export-credits-app',dir,file('credits'));
run('report-confidence',dir,file('credits'));
const master=read('people-master.json');
const direct=read('direct.json');
assert.deepEqual(new Set(master.articles.map(x=>x.branch)),new Set(direct.map(x=>x.branch)));
assert(master.articles.filter(x=>x.authorIds.length).length>=direct.length*.8,'Author coverage dropped');
assert(master.articles.filter(x=>x.translatorIds.length).length>=16000,'Translator coverage dropped');
