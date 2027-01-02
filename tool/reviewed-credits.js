const fs=require('fs'),{clean}=require('./branch-snippets');
function licenseTranslator(url,s){
 const match=s.match(/译者\s*([^，]{1,60})，来自\s*SCP-CN\s*维基\s*。译文链接：\s*(https?:\/\/[^\s。]+)/i)||s.match(/Được dịch sang Tiếng Việt bởi\s+([^,]{1,60}), từ Wiki SCP-VN\. Nguồn bản dịch:\s*(https?:\/\/[^\s]+)/i);
 if(!match||match[2].replace(/^http:/,'https:').replace(/\.$/,'')!==url)return;
 const name=match[1].trim();
 if(/^[\p{L}\d _.-]{2,45}$/u.test(name)&&!/(?:unknown|deleted|不明|匿名|和|与|以及| và | and )/i.test(name))return name;
}
function readProof(dir){
 const map=new Map();
 function add(url,name,source,basis){map.set(url,{name,source,basis})}
 const jp='https://scp-jp.wikidot.com/',cn='https://scp-wiki-cn.wikidot.com/';
 for(const n of [4087,4360,4595])add(jp+'scp-'+n,'C-Dives',jp+'author:c-dives','reviewedPortfolio');
 add(jp+'scp-2718-j','Imerimo',jp+'author:imerimo','reviewedPortfolio');
 add(cn+'scp-4352','ZhongZh',cn+'zhongzh-s-personnel-file','reviewedPortfolio');
 add('https://scp-pt-br.wikidot.com/scp-099','AdrianoKing','https://scp-pt-br.wikidot.com/forum/t-4960444/scp-099','reviewedDiscussion');
 const es='https://lafundacionscp.wikidot.com/scp-6614';
 add(es,'Dc_Yerko',es,'reviewedByline');
 function parse(url,path){
 if(!fs.existsSync(path))return;
 const s=clean(fs.readFileSync(path,'utf8')),name=licenseTranslator(url,s);
 if(name)add(url,name,url,'renderedLicense');
 const asset=s.match(/この作品は\s*([^。]{1,45}?)\s*が執筆しました。\s*画像は\s*([^。]{1,45}?)\s*によって制作されました。/);
 if(asset)map.set(url,{...map.get(url),writer:asset[1],artist:asset[2]});
 if(url==='https://scp-vn.wikidot.com/scp-8934'&&s.includes('Tên tệp: 刻.jpg Tác giả: S D Locke')&&s.includes('Tác giả: Karathh'))map.set(url,{...map.get(url),writer:'Karathh',artist:'S D Locke'});
 }
 if(fs.existsSync(dir+'/audit100/sample.json'))for(const r of JSON.parse(fs.readFileSync(dir+'/audit100/sample.json')))parse(r.url,dir+'/audit100/'+r.no+'-local.html');
 if(fs.existsSync(dir+'/licenses'))for(const f of fs.readdirSync(dir+'/licenses')){
 const [b,slug]=f.split('_');if(!slug?.endsWith('.html'))continue;
 parse('https://'+({vn:'scp-vn',cn:'scp-wiki-cn',jp:'scp-jp'})[b]+'.wikidot.com/'+slug.slice(0,-5),dir+'/licenses/'+f);
 }
 const {file}=require('./branch-snippets');
 if(fs.existsSync(dir+'/branches/sample.json'))for(const r of JSON.parse(fs.readFileSync(dir+'/branches/sample.json'))){
  if(['cn','vn','jp'].includes(r.branch))parse(r.url,file(r.url,dir));
 }
 for(const item of require('./confirmed-credits.json')){
  const old=map.get(item.url)||{};
  if(item.translator)add(item.url,item.translator,item.url,'reviewedByline');
  else map.set(item.url,{...old,correction:item});
 }
 return map;
}
function applyProof(p,proof){
 const c=proof?.correction;
 if(c&&!p.originalStatus&&c.url===p.url&&JSON.stringify(c.before)===JSON.stringify(p.authors.map(a=>a.name))){
  p.previousAuthors=p.authors;
  p.authors=c.authors.map(name=>p.authors.find(a=>a.name===name)||{name});
  p.sources=[c.source||p.url];p.basis='reviewedByline';p.reviewReason=c.reason;
  delete p.candidates;delete p.coauthorEvidence;
 }
 if(proof?.name&&!p.translatorStatus&&!p.translators.length){
 p.translators=[{name:proof.name}];p.translatorBasis=proof.basis;p.translatorEvidence={source:proof.source};
 }
 if(proof?.artist&&p.authors.some(a=>a.name===proof.writer)&&p.authors.some(a=>a.name===proof.artist)){
 p.assetCorrection={name:proof.artist,source:p.url,writer:proof.writer};
 p.authors=p.authors.filter(a=>a.name!==proof.artist);
 }
 for(const a of [...p.authors,...p.translators])if(a.id==='communism-will-win'&&!a.userId){
 a.userId='617958';a.avatarUrl='https://www.wikidot.com/avatar.php?userid=617958';a.identitySource='https://scp-cs.wikidot.com/scp-4018';
 }
}
module.exports={licenseTranslator,readProof,applyProof};
