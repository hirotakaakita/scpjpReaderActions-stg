'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {packCredits}=require('../tool/integrate-catalog-credits');
const {generateMobileCatalogs}=require('../mobile-catalog');
const {readDelivery}=require('../catalog-arrivals');
const url='https://scp-jp.wikidot.com/scp-8675',key=url.slice(8);
const id='wikidot:123';
const people=new Map([[id,{name:'Example',avatarUrl:'https://www.wikidot.com/avatar.php?userid=123'}]]);
const row={url,branch:'jp',authorIds:[id],translatorIds:[],confidence:{author:{[id]:'A'},translator:{}}};
const source={language:'jp',timestamp:'2026-01-01T00:00:00Z',totalCount:1,data:[{
 itemId:'scp-8675',numericItemId:8675,titleJP:'Title',urlJP:url.replace('https:','http:'),
 isTranslatedJP:true,extractedFrom:'scp-series',pageType:'scp-series',contentType:'scp',
 lastUpdated:'2026-01-01T00:00:00Z',tags:[]
}]};
test('credits are URL scoped and require confirmed roles',()=>{
 const pack=packCredits(source,people,[row]);
 assert.deepEqual(pack.people,[[id,'Example',1]]);
 assert.deepEqual(pack.articles[key],[{0:'A'},{}]);
 assert.throws(()=>packCredits(source,people,[{...row,branch:'en'}]));
 assert.throws(()=>packCredits(source,people,[{...row,originalStatus:'unknown'}]));
 assert.throws(()=>packCredits(source,people,[{...row,confidence:{author:{[id]:'C'}}}]));
 assert.equal(packCredits(source,people,[{...row,originalStatus:'anonymous',authorBasis:'partialOriginal'}]).articles[key][2],'anonymous');
});
test('a credits-only delivery updates v3 once without changing the older channels',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'credit-catalog-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const input=path.join(root,'local-data'),dir=path.join(input,'jp');
 fs.mkdirSync(dir,{recursive:true});
 const build=credits=>{
  fs.writeFileSync(path.join(dir,'scp-data.json'),JSON.stringify({...source,credits}));
  fs.writeFileSync(path.join(dir,'meta.json'),JSON.stringify({lastUpdated:source.timestamp,totalCount:1}));
  generateMobileCatalogs(input);
  return readDelivery(path.join(input,'mobile-v3','jp'));
 };
 const first=build(),pack=packCredits(source,people,[row]),second=build(pack);
 assert(Date.parse(second.timestamp)>Date.parse(first.timestamp));
 assert.deepEqual(first.data,second.data);
 assert.deepEqual(second.credits,pack);
 assert.deepEqual(build(pack),second);
 for(const channel of ['mobile-v1','mobile-v2'])assert.equal(readDelivery(path.join(input,channel,'jp')),null);
});
