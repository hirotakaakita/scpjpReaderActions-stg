'use strict';
// Accept only a dedicated byline, never free text from an article body.
function readByline(labels,slug,valid){
 const by=labels.filter(([t])=>t==='by').map(([,line])=>line);
 for(const line of by){
  if(!line.toLowerCase().includes(slug.toLowerCase())&&!/^\[\[size [^\]]+\]\]\s*autorstwa /i.test(line))continue;
  const tail=line.split(/\s+(?:by|autorstwa)\s+/i)[1];
  if(!tail)continue;
  const names=[];
  const residue=tail.replace(/\[\[\*?user\s+#?([^\]]+)\]\]|\[\[\[\/?[\w:-]+\|([^\]]+)\]\]\]|\[\/[\w:-]+\s+([^\]]+)\]/gi,(_,a,b,c)=>{
   names.push((a||b||c).trim());return '';
  }).replace(/\[\*?https?:\/\/[^\s]+\s+#\]|\[\[\/size\]\]/gi,'');
  if(names.length&&names.every(valid)&&/^(?:[\s,.、，&+]|and|i|및)*$/iu.test(residue))return {kind:'by',names};
 }
 for(const kind of ['module','parameter']){
  const items=labels.filter(([type])=>type===kind);
  if(items.length!==1)continue;
  const value=items[0][1].replace(/^\|[^=]+=/,'').replace(/\[\[\*?user\s+#?([^\]]+)\]\]/gi,'$1').replace(/\]\]$/,'').trim();
  if(!value||/^(?:info|author|staff|admin|details|name)$/i.test(value)||/[\[\]{}<>|=/:#()]/.test(value)||/点击|详[情細]|licen[cs]e|image|illustrat|translated|rewrite|unknown|anonymous|deleted/i.test(value))continue;
  const names=value.split(/\s*(?:[,，、&+]|与)\s*|\s+(?:and|i|y|및|oraz)\s+/i).map(t=>t.trim());
  if(names.every(n=>valid(n)&&n.length<=45))return {kind,names};
 }
}
module.exports={readByline};
