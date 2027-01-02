const test=require('node:test'),assert=require('node:assert/strict');
const {historyIndex,proofFor,contradictsCreator,creditFields}=require('../tool/credit-history-proof');
const {posts}=require('../tool/collect-credit-discussions');
const {revisionNames}=require('../tool/credit-revision');
const url='https://scp-wiki-cn.wikidot.com/scp-1945';
const index=comments=>historyIndex(file=>file==='history.ndjson'?[{url,comments}]:[]);
test('translator and updater require separate identities',()=>{
 const text='作者：Liquid_Nightfury\n翻譯：ashausesall 更新M Element';
 const h=index([[0,42,text]]);
 assert.equal(h.get(url).translator,'ashausesall');
 assert.deepEqual(revisionNames([[0,text]]).translator,[]);
 assert.deepEqual(revisionNames([[0,text]],h.get(url).translator).translator,['ashausesall']);
 assert.ok(contradictsCreator(h,url,{name:'M Element'}));
 assert.equal(index([[0,42,text],[1,2,'重译']]).get(url).translator,undefined);
});
test('conflicting, withdrawn or asset credits do not confirm a translator',()=>{
 const proof=extra=>proofFor(index([[3,1,'译者：Abe'],...extra]),url,'translator',{name:'Abe',userId:2});
 assert.equal(proof([]).revision,3);
 assert.equal(proof([[4,1,'译者：Bob']]),undefined);
 assert.equal(proof([[4,1,'翻譯撤換']]),undefined);
 assert.deepEqual(creditFields('图片作者：Abe').author,[]);
});
test('posted quotes and signatures cannot count as self statements',()=>{
 assert.deepEqual(posts('<div id="post-9"><div class="info"><a onclick="userInfo(42)"></a></div><div id="post-content-9"><blockquote>mine</blockquote>hello<div class="signature">me</div></div></div>'),[['9','42','hello']]);
});
test('reviewed post needs matching identity, permalink and text',()=>{
 const f=require('../tool/checked-forum-credits.json').find(x=>x.role==='author');
 function check(id=f.userId,post=f.post,text=f.anchor){
 const h=historyIndex(file=>file==='discussions.ndjson'?[{...f,comments:[[post,f.userId,text]]}]:[]);
 return proofFor(h,f.url,'author',{userId:id,name:'example'});
 }
 assert.equal(check().kind,'forumStatement');
 assert.equal(check('0'),undefined);
 assert.equal(check(undefined,'0'),undefined);
 assert.equal(check(undefined,undefined,'changed'),undefined);
});
