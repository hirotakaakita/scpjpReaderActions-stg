'use strict';
function marker(name){
 const s=name?.normalize('NFKC').trim();
 if(/^(?:anonymous|anon|匿名|無名氏|无名氏|佚名|anonyme|anónimo|anonimo|anônimo|аноним|анонім|익명|ẩn danh|anonim|anonym|مجهول الهوية)$/iu.test(s))return 'anonymous';
 if(/^(?:(?:an )?unknown(?: author)?|author unknown|著者不明|作者不明|原著者不明|作者未知|不明|desconocido|inconnu|unbekannt|неизвестно|автор неизвестен|автор невідомий|작자 미상|저자 미상|nieznany|desconhecido|sconosciuto|không rõ|غير معروف)$/iu.test(s))return 'unknown';
}
function byline(names){
 const status=names.map(marker).find(Boolean);
 return status?{status}:{};
}
function protect(row,source,record){
 if(row.authors.length)row.previousAuthors=row.authors;
 row.authors=record.authors.map(a=>row.authors.find(b=>b.name===a.name)||a);
 row.basis=row.authors.length?'partialOriginal':'originalUnavailable';
 row.originalStatus=record.status;
 row.sources=[source];
 delete row.candidates;
 delete row.coauthorEvidence;
}
module.exports={marker,byline,protect};
