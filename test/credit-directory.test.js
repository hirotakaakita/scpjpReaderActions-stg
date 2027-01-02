'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {additionalTranslators}=require('../tool/credit-people');
const {valid}=require('../tool/resolve-scp-credits');
const {historyIndex,proofFor}=require('../tool/credit-history-proof');
const roles=[{type:'SUBMITTER',user:{name:'Example'}}];
const names=(lines,accounts=roles)=>additionalTranslators(lines,valid,accounts).map(x=>x.name);
test('plain template credits require matching local attribution and an explicit role',()=>{
 assert.deepEqual(names(['|translator=Example]]']),['Example']);
 assert.deepEqual(names(['|translator=Other]]']),[]);
 assert.deepEqual(names(['|translator=Example]]'],[{type:'AUTHOR',user:{name:'Example'}}]),[]);
 assert.deepEqual(names(['[[include :scp-vn:component:license-box |author=Other |translator=Example]]']),['Example']);
 assert.deepEqual(names(['|author=Example']),[]);
 assert.deepEqual(names([]),[]);
});
test('linked local roles accept a table or label and reject unrelated prose or superseded credits',()=>{
 assert.deepEqual(names(['||= [[span class="bt bb"]] Dịch bởi [[/span]] [[*user Person]] ||']),['Person']);
 assert.deepEqual(names(['**Traducteur :** [[user Person]]']),['Person']);
 assert.deepEqual(names(['**翻訳者:** [[*user Person]]','旧訳: [[user Other]]']),[]);
 assert.deepEqual(names(['> 翻訳者: [[*user Person]]']),[]);
 assert.deepEqual(names(['**翻訳者:** [[*user Person]]','訳者: 不明']),[]);
});
test('coauthor is limited to the verified post and account',()=>{
 const f=require('../tool/checked-forum-credits.json').find(x=>x.coauthorId);
 const h=historyIndex(k=>k==='discussions.ndjson'?[{...f,comments:[[f.post,f.userId,f.anchor]]}]:[]);
 const p={name:'Dr Ore',userId:f.coauthorId};
 assert.equal(proofFor(h,f.url,'author',p).kind,'forumCoauthor');
 assert.equal(proofFor(h,f.url,'translator',p),undefined);
 assert.equal(proofFor(h,f.url,'author',{...p,userId:123}),undefined);
});
