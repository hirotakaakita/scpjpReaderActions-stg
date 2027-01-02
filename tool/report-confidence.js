'use strict';
const fs=require('fs'),z=require('zlib'),assert=require('assert/strict'),path=require('path');
const d=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
const read=f=>JSON.parse(fs.readFileSync(path.join(d,f)));
const rows=read('resolved.json'),master=read('people-master.json'),people=new Map(master.people.map(p=>[p.id,p]));
const audit=fs.readFileSync(path.join(d,'credit-evidence.ndjson'),'utf8').trim().split('\n').map(JSON.parse);
const lookup=new Map(master.articles.map((r,i)=>[r.url,{r,i}]));
const roles=['author','translator'],summary=[['支部','全記事','著者表示','翻訳者表示','S','A','B','C（非表示）','執筆一覧照合','翻訳一覧照合']];
const reasons={linkedTranslator:'翻訳者欄とアカウントの一致',revisionConflict:'履歴の明記と作成者が不一致',forumConflict:'議論で転載・別名義を確認',forumStatement:'議論で本人確認',forumTranslation:'議論で訳者明記',forumCoauthor:'議論で共著明記',revisionCredit:'編集履歴の署名',revisionStatement:'本人の初版コメント',revisionCoauthor:'初版で共著者明記',translatorConflict:'公開ページの訳者と不一致',signedAccount:'署名欄の数値ID',nativeField:'原文の署名',translatedByline:'原文の記録と翻訳版の署名',roleAndCreator:'担当記録と作成者ID一致',initialTranslationCredit:'初版の訳者明記',invalidName:'不明・無効な名前',insufficient:'裏付け不足',assetRole:'素材担当の可能性',editionConflict:'版・原文リンクの不一致',differentOriginal:'原文候補が別作品',oppositeRole:'作品一覧の役割不一致',roleConflict:'著者と翻訳者が重複',citationConflict:'原文署名との差異',unresolvedCredit:'前回の照合で差異あり',identityConflict:'ID競合',unknownOriginal:'原文で著者不明'};
const sheet=[['支部','記事','役割','名前','人物キー','ランク','判定理由','照合先','支部根拠','作成者ID照合','作品一覧','見出し','議論・編集履歴','リビジョン']];
const hosts=JSON.parse(fs.readFileSync(path.join(out,'hosts.json')));
for(const b of master.branches){
 const pack=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(out,b+'.json.gz'))));
 const articles=master.articles.filter(r=>r.branch===b);
 assert.equal(articles.length,Object.keys(pack.articles).length);
 for(const r of articles){
  const u=new URL(r.url),entry=pack.articles[u.host+u.pathname];
  assert.equal(hosts[u.host==='scp-nd.wikidot.com'?u.host+u.pathname.split(':')[0]:u.host],b);
  for(const role of roles){
   assert.deepEqual(entry[role],r.confidence[role]);
   for(const [id,rank] of Object.entries(entry[role])){
    assert(['S','A','B'].includes(rank)&&pack.people[id]);
    assert(people.get(id)[role].includes(lookup.get(r.url).i));
   }
  }
 }
 const v=audit.filter(x=>x.branch===b);
 summary.push([b,rows.filter(r=>r.branch===b).length,...roles.map(role=>articles.filter(r=>r[role+'Ids'].length).length),...['S','A','B','C'].map(k=>v.filter(x=>x.rank===k).length),...roles.map(role=>v.filter(x=>x.role===role&&x.portfolio).length)]);
}
for(const x of audit){
 const published=lookup.get(x.url)?.r.confidence[x.role][x.id];
 if(x.rank==='C')assert(!published,x.url);else assert.equal(published,x.rank);
 sheet.push([x.branch,x.url,x.role==='author'?'著者':'翻訳者',x.name,x.id,x.rank,reasons[x.reason]||x.reason,x.source,x.witness,x.creatorId,x.portfolio,x.section,x.history?.link,x.history?.revision]);
}
for(const r of rows.filter(r=>r.basis==='originalUnavailable'))assert(!lookup.get(r.url)?.r.authorIds.length);
const total=['ALL',...summary[0].slice(1).map((_,i)=>summary.slice(1).reduce((n,r)=>n+r[i+1],0))];
summary.push(total);
const csv=(file,table)=>fs.writeFileSync(path.join(d,file),'\ufeff'+table.map(r=>r.map(x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'));
csv('confidence-branches.csv',summary);csv('confidence-details.csv',sheet);
console.log(total);
if(!fs.existsSync(path.join(d,'branches/result.json')))return;
const old=read('branches/result.json');
for(const role of roles){
 const k=role==='author'?'ac':'tc',fields=role==='author'?'named':'trans';
 const matches=old.filter(x=>x[k]==='一致'),diff=old.filter(x=>x[k]==='差異');
 const full=x=>(lookup.get(x.url)?.r[role+'Ids']||[]).length===x[fields].length;
 console.log(role,matches.length,matches.filter(full).length,diff.map(x=>[x.no,lookup.get(x.url)?.r[role+'Ids'].length||0]));
 console.log('reverse',master.articles.filter(x=>x[role+'Basis']==='reversePortfolio').length);
}
