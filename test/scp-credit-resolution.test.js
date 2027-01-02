'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {resolveWork,valid}=require('../tool/resolve-scp-credits');
const {citation}=require('../tool/extract-scp-citations');
const url='https://scp-wiki.wikidot.com/scp-555';
const credit=(name,path='/scp-555')=>citation(url,`Cite this page as:<blockquote><p>"<a href="${path}">SCP-555</a>" by ${name}, from the SCP Wiki.</p></blockquote>`);
const row=(branch,authors=[])=>({branch,url:branch==='en'?url:'https://scp-'+branch+'.wikidot.com/scp-555',authors,translators:[]});
const attr=(type,name)=>({type,user:{name}});
const resolve=(group,entries=[],slug='scp-555')=>resolveWork({4:slug,8:'en'},group,new Map(entries),new Map());
test('citation requires its own article and excludes rewrites and editors',()=>{
 assert.deepEqual(credit('Anna and Bee, rewritten by C').authors,[{name:'Anna'},{name:'Bee'}]);
 assert.deepEqual(credit('Anna, edited by B').authors,[{name:'Anna'}]);
 assert.equal(credit('Anna','/scp-554'),undefined);
 assert.equal(credit('Unknown Author, rewritten by C').status,'unknown');
});
test('unknown and deleted placeholders are excluded, named former accounts survive',()=>{
 for(const n of ['???','Anonymous','an unknown author','(user deleted)','Account Deleted','著者不明','wd:deleted-123'])assert.equal(valid(n),false);
 assert.equal(valid('wd:deleted-NamedWriter'),true);
});
test('coauthors are inherited, translator is local to the matching translation',()=>{
 const a=row('en',[{name:'A'},{name:'B'}]),b=row('jp'),c=row('fr');
 resolve([a,b,c],[[b.url,{translationOf:{url},attributions:[attr('TRANSLATOR','J')]}]]);
 assert.deepEqual(b.authors,a.authors);
 assert.deepEqual(b.translators,[{name:'J'}]);
 assert.deepEqual(c.translators,[]);
});
test('a submitter never counts as a credited author',()=>{
 const a=row('en'),b=row('jp');resolve([a,b],[[url,{attributions:[attr('SUBMITTER','P')]}]]);
 assert.deepEqual(b.authors,[]);assert.deepEqual(b.candidates,[{name:'P'}]);
});
test('do not collapse SCP-001 or split votes',()=>{
 const a=row('en'),b=row('jp',[{name:'A'}]),c=row('fr',[{name:'B'}]);
 resolve([a,b,c]);assert.deepEqual(a.authors,[]);
 resolve([a,b],[],'scp-001');assert.deepEqual(a.authors,[]);
});
test('a translation on the original host cannot supply its submitter',()=>{
 const a=row('en');resolve([a],[[url,{translationOf:{url:'http://other'},attributions:[attr('SUBMITTER','P')]}]]);
 assert.equal(a.basis,'missing');
});
test('a lone translation credit needs corroboration before propagation',()=>{
 const en=row('en'),jp=row('jp',[{name:'Author'}]),fr=row('fr');
 resolve([en,jp,fr]);assert.deepEqual(fr.authors,[]);
 resolve([en,jp,fr],[[url,{attributions:[attr('SUBMITTER','Author')]}]]);
 assert.deepEqual(fr.authors,jp.authors);
});
test('unrelated translations cannot supply translator credits',()=>{
 const en=row('en'),jp=row('jp');
 resolve([en,jp],[[jp.url,{translationOf:{url:'http://scp-wiki.wikidot.com/scp-999'},attributions:[attr('TRANSLATOR','Wrong')]}]]);
 assert.deepEqual(jp.translators,[]);
});
test('coauthor supplement preserves user IDs, names and ignores incompatible sets',()=>{
 const {expandAuthors}=require('../tool/resolve-scp-credits');
 const local=[{name:'A',id:'a',avatarUrl:'https://example.org/a'}];
 assert.deepEqual(expandAuthors(local,[{name:'a'},{name:'B'}]),[...local,{name:'B'}]);
 assert.equal(expandAuthors(local,[{name:'B'},{name:'C'}]),local);
});
test('agreement between original citation and AUTHOR corrects an image-only local attribution',()=>{
 const a=row('en',[{name:'Artist'}]),b=row('jp',[{name:'Writer',id:'writer'}]);
 resolveWork({4:'scp-555',8:'en'},[a,b],new Map([[url,{attributions:[attr('AUTHOR','Writer')]}]]),new Map(),{[url]:{authors:[{name:'Writer'}]}});
 assert.equal(a.authors[0].name,'Writer');assert.equal(a.previousAuthors[0].name,'Artist');assert.equal(b.authors[0].id,'writer');
});
test('linked article bylines allow localized separators and reject image metadata',()=>{
 const {linkedByline}=require('../tool/resolve-scp-credits');
 assert.deepEqual(linkedByline(['**作者：**[[*user #A]]、[[*user B]]']),[{name:'A'},{name:'B'}]);
 assert.deepEqual(linkedByline(['**Autores:** [[*user LucaaaC]] & [[*user vectorx1]]']).map(a=>a.name),['LucaaaC','vectorx1']);
 assert.deepEqual(linkedByline(['**Author:** [[*user A]] (image)']),[]);
 assert.deepEqual(linkedByline(['**Author:** [[*user A]]','**Filename:** photo']),[]);
});
test('inline markup in license names is decoded with no loss of coauthors',()=>{
 assert.deepEqual(credit('<strong>Writer</strong>, Dino<span style="white-space: pre-wrap;">--</span>Draws').authors,[{name:'Writer'},{name:'Dino--Draws'}]);
});
test('official unknown overrides a foreign consensus, a local claim and submitter',()=>{
 const a=row('en'),b=row('jp',[{name:'Other'}]),c=row('de',[{name:'Other'}]);
 b.translators=[{name:'Translator'}];
 resolveWork({4:'scp-555',8:'en'},[a,b,c],new Map([[url,{attributions:[attr('SUBMITTER','Other')]}]]),new Map(),{[url]:credit('Unknown Author, rewrite by C')});
 for(const p of [a,b,c]){
  assert.equal(p.originalStatus,'unknown');assert.deepEqual(p.authors,[]);assert.equal(p.candidates,undefined);
 }
 assert.equal(b.translators[0].name,'Translator');
});
test('only named original coauthors survive an anonymous credit',()=>{
 const a=row('en'),b=row('jp',[{name:'Guess'}]);
 resolveWork({4:'scp-555',8:'en'},[a,b],new Map(),new Map(),{[url]:credit('Anonymous and B')});
 assert.deepEqual(b.authors,[{name:'B'}]);assert.equal(b.originalStatus,'anonymous');
});
test('native AUTHOR placeholders block cross-branch guesses but missing credits do not',()=>{
 for(const name of ['著者不明','匿名','Unknown Author']){
  const a=row('en'),b=row('jp',[{name:'Other'}]),c=row('de',[{name:'Other'}]);
  resolve([a,b,c],[[url,{attributions:[attr('AUTHOR',name)]}]]);
  assert.deepEqual(a.authors,[]);assert.deepEqual(b.authors,[]);
 }
});
test('portfolio requires exact article link, same branch and matching submitter',()=>{
 const portfolios=new Map([['en:writer',{profile:'https://scp-wiki.wikidot.com/profile',person:{name:'Writer'},links:[url]}]]);
 for(const [name,expected] of [['Writer',1],['Different',0]]){
  const a=row('en'),b=row('jp');
  resolveWork({4:'scp-555',8:'en'},[a,b],new Map([[url,{attributions:[attr('SUBMITTER',name)]}]]),new Map(),{},portfolios);
  assert.equal(a.authors.length,expected);assert.equal(b.authors.length,expected);
 }
 const a=row('en');
 resolveWork({4:'scp-555',8:'en'},[a],new Map([[url,{attributions:[attr('SUBMITTER','Writer')]}]]),new Map(),{[url]:credit('Unknown Author')},portfolios);
 assert.deepEqual(a.authors,[]);
});
test('portfolio and translation claims cannot replace a named original citation',()=>{
 const a=row('en'),b=row('jp',[{name:'Another'}]);
 resolveWork({4:'scp-555',8:'en'},[a,b],new Map([[url,{attributions:[attr('SUBMITTER','Writer')]}]]),new Map(),{[url]:credit('Original')},new Map([['en:writer',{profile:'https://scp-wiki.wikidot.com/profile',person:{name:'Writer'},links:[url]}]]));
 assert.equal(a.authors[0].name,'Original');assert.equal(b.authors[0].name,'Original');assert.equal(b.previousAuthors[0].name,'Another');
});
test('dedicated multilingual author components and guarded inline links',()=>{
 const {readByline}=require('../tool/credit-byline'),parse=(type,s)=>readByline([[type,s]],'scp-495-ko',valid);
 assert.deepEqual(parse('by','**SCP-495-KO** - Example by [[*user Agent S K]] & [[*user Aiken Drum]]').names,['Agent S K','Aiken Drum']);
 assert.deepEqual(parse('module','Ana y Beatriz').names,['Ana','Beatriz']);
 assert.equal(parse('by','**SCP-496-KO** by [[user Other]]'),undefined);
 assert.equal(parse('module','info'),undefined);
 assert.equal(parse('parameter','|author=Unknown Author'),undefined);
});
const {applyTranslators,parseTranslators,profileIndex,enrich}=require('../tool/credit-people');
test('only explicit local translator lines supply linked translators',()=>{
 const r=parseTranslators(['**Překladatel:** [[*user A]] a [[user B]]','**Author:** [[user Other]]','> **Translator:** [[user Photo]]'],valid);
 assert.deepEqual(r.names,[{name:'A'},{name:'B'}]);
 assert.deepEqual(parseTranslators(['**Übersetzer:** [[*user A]] und von [[*user Editor]] ins neue Wiki übernommen'],valid).names,[{name:'A'}]);
 assert.deepEqual(parseTranslators(['**翻訳責任者:** [[*user J]]'],valid).names,[{name:'J'}]);
});
test('plain translator name requires evidence and anonymous records stay private',()=>{
 const p=row('jp');
 applyTranslators(p,{lines:['翻訳者: 匿名']},{attributions:[attr('SUBMITTER','A')]},valid);
 assert.deepEqual(p.translators,[]);
 assert.equal(p.translatorStatus,'anonymous');
 assert.deepEqual(parseTranslators(['|translator=A]]'],valid).names,[]);
 assert.deepEqual(parseTranslators(['|translator=A]]'],valid,['A']).names,[{name:'A'}]);
});
test('profile enrichment requires consistent display name and account ID',()=>{
 const entry={lookup:'A',wikidotInfo:{displayName:'A',unixName:'aaa',wikidotId:58}};
 const index=profileIndex([entry]);
 assert.equal(enrich({name:'A'},index).avatarUrl,'https://www.wikidot.com/avatar.php?userid=58');
 assert.equal(enrich({name:'A',id:'someone'},index).avatarUrl,undefined);
 assert.equal(enrich({name:'A',userId:'42'},index).avatarUrl,undefined);
 assert.equal(enrich({name:'A'},profileIndex([entry,{lookup:'a',wikidotInfo:{...entry.wikidotInfo,wikidotId:68}}])).avatarUrl,undefined);
});
const {portfolioEvidence,applyPortfolio}=require('../tool/translator-portfolios');
test('translation portfolio requires owner, local link, and a matching submitter',()=>{
 const portfolio={url:'http://scp-jp.wikidot.com/author:t',owners:['T'],names:['T'],lines:['++ 翻訳した記事','* [[[scp-555]]]']};
 const page={translationOf:{url},attributions:[attr('SUBMITTER','T')]};
 const p=row('jp'),q=row('de');
 const proof=portfolioEvidence([portfolio],[]);
 applyPortfolio(p,page,proof);applyPortfolio(q,page,proof);
 assert.deepEqual(p.translators,[{name:'T'}]);assert.deepEqual(q.translators,[]);
 for(const changes of [{owners:['Another']},{lines:['++ 翻訳予定','* [[[scp-555]]]']},{lines:['**非本人所翻译**','* [[[scp-555]]]']}]){
  const r=row('jp');applyPortfolio(r,page,portfolioEvidence([{...portfolio,...changes}],[]));assert.deepEqual(r.translators,[]);
 }
 const anon={...row('jp'),translatorStatus:'anonymous'};applyPortfolio(anon,page,proof);assert.deepEqual(anon.translators,[]);
});
test('editors cannot be appended as authors by cross-source coauthor expansion',()=>{
 const a=row('en');
 resolveWork({4:'scp-555',8:'en'},[a],new Map([[url,{attributions:[attr('AUTHOR','A'),attr('AUTHOR','B'),attr('AUTHOR','Editor')]}]]),new Map(),{[url]:credit('A, B, & edited by Editor')});
 assert.deepEqual(a.authors.map(a=>a.name),['A','B']);
});
test('a translator absent from an explicit original byline is not an extra author',()=>{
 const a=row('en'),writer={name:'Writer',id:'writer'},t={name:'Translator',id:'t'},b=row('jp',[writer,t]);
 b.translators=[t];
 resolveWork({4:'scp-555',8:'en'},[a,b],new Map(),new Map(),{[url]:credit('Writer')});
 assert.deepEqual(b.authors,[writer]);assert.deepEqual(b.translators,[t]);
});
test('cached thumbnails upgrade without requiring the profile service',()=>{
 const p={name:'Member',userId:'42',avatarUrl:'https://www.wikidot.com/avatar.php?userid=42&size=small'};
 assert.equal(enrich(p,new Map()).avatarUrl,'https://www.wikidot.com/avatar.php?userid=42');
});
