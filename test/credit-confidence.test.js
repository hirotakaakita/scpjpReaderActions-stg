'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {grade,same,workConflict}=require('../tool/credit-confidence');
const {collect,writingHeading,translationHeading}=require('../tool/translator-portfolios');
const {parseTranslators}=require('../tool/credit-people');
test('numeric accounts override aliases, not namespaces',()=>{
 assert(same({userId:'3',name:'Old'},{userId:3,name:'New'}));
 assert(!same({userId:3,name:'Old'},{userId:4,name:'Old'}));
 assert(!same({userId:3},{ruUserId:3}));
});
test('conflict vetoes all ranks, a single indirect signal is held',()=>{
 assert.equal(grade({bad:'asset',explicit:true,portfolio:true}),'C');
 assert.equal(grade({portfolio:true}),'C');
 assert.equal(grade({corroborated:true}),'B');
 assert.equal(grade({explicit:true}),'A');
 assert.equal(grade({explicit:true,portfolio:true}),'S');
});
test('the same number does not override a different edition or explicit original link',()=>{
 const local='https://scp-wiki-cn.wikidot.com/scp-8779',origin='https://scp-wiki.wikidot.com/scp-8779';
 assert(workConflict(local,origin,[],'SCP-8779（旧）'));
 assert(workConflict(local,origin,[origin+'-j'],''));
 assert(!workConflict(local,origin,[origin],''));
 assert(workConflict(local.replace('8779','001'),origin,[],''));
});
test('portfolio distinguishes personal works from translations, image roles and other hosts',()=>{
 const p={url:'https://scp-jp.wikidot.com/author:test',lines:['+ 執筆作品','[[[scp-123-jp]]]','+ 翻訳作品','[[[scp-100]]]','[[[scp-111]]] 挿絵','https://scp-wiki.wikidot.com/scp-112','+ 他人の翻訳','[[[scp-222]]]']};
 assert.deepEqual([...collect(p,[],writingHeading,true).keys()],['https://scp-jp.wikidot.com/scp-123-jp']);
 assert.deepEqual([...collect(p,[],translationHeading,true).keys()],['https://scp-jp.wikidot.com/scp-100']);
});
test('explicit role labels in ES, PT and VN cannot append illustrators',()=>{
 for(const label of ['Traducido por','Traduzido por','Được dịch sang Tiếng Việt bởi']){
 const item=label+' [[*user TestName]]';
 assert.equal(parseTranslators([item],()=>true).names[0].name,'TestName');
 assert.equal(parseTranslators([item+' 插图: [[*user Artist]]'],()=>true).names.length,0);
 }
});
const {field}=require('../tool/extra-credit');
const {revisionNames,localTranslators,signedIds}=require('../tool/credit-revision');
test('revision zero separates the original, translation, partial translation and proofreading',()=>{
 const x=revisionNames([[1,'翻译：Editor'],[0,'原作者：A Writer\t翻譯：Translator,Part2(部份內容)\n校對/更新：Editor']]);
 assert.deepEqual(x,{author:['A Writer'],translator:['Translator','Part2']});
 assert.deepEqual(revisionNames([[0,'搬运自论坛 作者X 译者NewName 本人进行了校对']]).translator,['NewName']);
 assert.deepEqual(revisionNames([[0,'翻译：不明；校对：Editor']]).translator,[]);
});
test('source bylines must exclude illustration and rewrite comments',()=>{
 assert.deepEqual(field('[[include component:license-box author=First, Second]]'),['First','Second']);
 assert.deepEqual(field('本文作者为[[*user Writer]]，该作者的更多作品'),['Writer']);
 assert.deepEqual(field('**Original-Autor:** [[*user Writer]]'),['Writer']);
 assert.equal(field('> **图像作者：**[[*user Wrong]]'),undefined);
 assert.equal(field('Author: [[*user A]] (illustration)'),undefined);
 assert.equal(field('由[[*user Nobody]]。'),undefined);
});
test('nested translation series are limited to the marked subsection',()=>{
 const profile={url:'https://scp-pl.wikidot.com/u',lines:['++ Moje tłumaczenia','[[collapsible show="Seria III"]]','[[[scp-301]]]','[[/collapsible]]','++ Inne','[[[scp-302]]]']};
 assert.deepEqual([...collect(profile,[],translationHeading,true).keys()],['https://scp-pl.wikidot.com/scp-301']);
});
test('rendered credit ends before the importer and image credits',()=>{
 assert.deepEqual(localTranslators('<div id="page-content"><p>Übersetzer: First und wurde von Second ins neue Wiki übernommen</p></div>','https://scp-wiki-de.wikidot.com/scp-001'),['First']);
 const line='<p>Autores: <a onclick="userInfo(11)">A</a> &amp; <a onclick="userInfo(22)">B</a></p>';
 assert.deepEqual(signedIds('<div id="page-content">'+line),['11','22']);
 assert.deepEqual(signedIds('<div id="page-content"><p>Filename: test.png</p>'+line),[]);
});
