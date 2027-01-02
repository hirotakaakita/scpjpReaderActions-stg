'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LANGUAGES } = require('../languages');

function articleKey(url) {
  const u = new URL(url);
  return u.host + u.pathname.replace(/\/$/, '');
}

// Per-branch dictionary. Row positions are not stable across catalog rebuilds.
function packCredits(source, people, articles) {
  const keys = new Set(source.data.filter(r => r.urlJP).map(r => articleKey(r.urlJP)));
  const pack = {version: 1, people: [], articles: {}};
  const indexes = new Map();
  function person(id) {
    if (!indexes.has(id)) {
      const p = people.get(id);
      assert(p && p.name, 'Unresolved contributor '+id);
      const entry = [id, p.name];
      if (p.avatarUrl) {
        const standard = id.startsWith('wikidot:') &&
          p.avatarUrl === 'https://www.wikidot.com/avatar.php?userid='+id.slice(8);
        entry.push(standard ? 1 : p.avatarUrl);
      }
      indexes.set(id, pack.people.length);
      pack.people.push(entry);
    }
    return indexes.get(id);
  }
  for (const r of articles) {
    const key = articleKey(r.url);
    assert(r.branch === source.language && keys.has(key) && !pack.articles[key], key);
    const roles = ['author','translator'].map(role => {
      const refs = {};
      for (const id of r[role+'Ids']) {
        const rank = r.confidence[role][id];
        assert(['S','A','B'].includes(rank),key);
        refs[person(id)] = rank;
      }
      return refs;
    });
    if (r.originalStatus) {
      assert((!r.authorIds.length || r.authorBasis==='partialOriginal') && ['anonymous','unknown'].includes(r.originalStatus),key);
      roles.push(r.originalStatus);
    }
    pack.articles[key] = roles;
  }
  return pack;
}

function integrate(root,master) {
  assert.equal(master.version,2);
  const people = new Map(master.people.map(p => [p.id,p]));
  const branches = Object.groupBy(master.articles,r => r.branch);
  assert.deepEqual(new Set(Object.keys(branches)),new Set(Object.keys(LANGUAGES)));
  const { stringifyAsciiSafe } = require('../local-crawler');
  for (const [branch,articles] of Object.entries(branches)) {
    const dir = path.join(root,branch);
    const source = JSON.parse(fs.readFileSync(path.join(dir,'scp-data.json')));
    const meta = JSON.parse(fs.readFileSync(path.join(dir,'meta.json')));
    assert(source.language === branch && source.timestamp === meta.lastUpdated);
    const credits = packCredits(source, people, articles);
    if (JSON.stringify(source.credits) === JSON.stringify(credits)) continue;
    delete source.credits;
    meta.lastUpdated = source.timestamp = new Date(Math.max(Date.now(),Date.parse(source.timestamp)+1)).toISOString();
    // Keep existing article formatting and the legacy ASCII-safe encoding.
    const compact = JSON.stringify(credits).replace(/[^ -~]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    const json = stringifyAsciiSafe(source).slice(0,-2)+',\n  "credits": '+compact+'\n}';
    for (const target of branch==='jp' ? [dir,root] : [dir]) {
      fs.writeFileSync(path.join(target,'scp-data.json'),json);
      fs.writeFileSync(path.join(target,'meta.json'),stringifyAsciiSafe(meta));
    }
    console.log(branch,credits.people.length,articles.length,compact.length);
  }
}
if(require.main===module) integrate(path.resolve(process.argv[3]||'local-data'),JSON.parse(fs.readFileSync(process.argv[2])));
module.exports={packCredits, integrate};
