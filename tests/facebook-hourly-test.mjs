/* Runs the real hourly job in isolated scratch, with stubbed public inputs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const day = 86400000, now = Date.parse("2026-12-17T11:00:00Z"), date = d => new Date(now - d * day).toISOString();
const old = {title:'Old', date:date(21)}, recent = {title:'Recent', date:date(2)};
const fb = (items, coverage = 'complete') => ({id:'facebook', name:'Facebook', items, items_coverage:coverage});
const ig = {id:'instagram', name:'Instagram', items:[old]};
const cases = [
  ['incomplete old', [fb([old], 'partial'), ig], false, false],
  ['malformed recent sibling', [fb([null,recent]), ig], false, false],
  ['duplicate mixed coverage', [fb([recent]), fb([old],'partial'), ig], false, false],
  ['malformed history projection', [null,{...fb([recent,null]),metrics:[null]},ig], false, false],
  ['future next to valid recent', [fb([recent,{title:'Future',date:date(-1)}]),ig], false, false],
  ['impossible calendar date', [fb([{title:'Invalid',date:'2026-11-31T12:00:00+04:00'}]),ig], false, false],
  ['verified recent', [fb([recent]),ig], false, true],
  ['verified old', [fb([old]),ig], true, false],
];
for (const [name,platforms,alert,recovered] of cases) {
  const tmp = mkdtempSync(join(tmpdir(),'makkook-facebook-'));
  try {
    mkdirSync(join(tmp,'scripts'));
    cpSync(new URL('../decisions.js',import.meta.url),join(tmp,'decisions.js'));
    cpSync(new URL('../scripts/hourly-decisions.mjs',import.meta.url),join(tmp,'scripts/hourly-decisions.mjs'));
    writeFileSync(join(tmp,'decisions.json'),JSON.stringify({items:[{key:'silent-facebook',title:'Facebook 21 days'},{key:'other',title:'Unrelated card'}]}));
    writeFileSync(join(tmp,'stub.mjs'),`const RealDate = Date; globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [${now}])); } static now() { return ${now}; } }; globalThis.fetch = async (url) => url.includes('mohandes-stats/data.json') ? new Response(${JSON.stringify(JSON.stringify({updated_at:date(0),platforms}))}) : new Response('', {status:404});`);
    const result = spawnSync(process.execPath,['--import','./stub.mjs','scripts/hourly-decisions.mjs'],{cwd:tmp,encoding:'utf8',timeout:10000});
    assert.equal(result.status,0,name+': hourly job writes successfully '+result.stderr);
    const out = JSON.parse(readFileSync(join(tmp,'decisions.json'),'utf8'));
    assert.equal(out.items.some(i=>i.key==='silent-facebook'),alert,name+': current Facebook alert');
    assert.equal(out.changes.resolved.some(i=>i.key==='silent-facebook'),recovered,name+': no false Facebook recovery');
    assert.equal(out.resolvedLog.some(i=>i.sig.startsWith('silent-facebook|')),recovered,name+': no false remembered recovery');
    assert.ok(out.items.some(i=>i.key==='silent-instagram'),name+': unrelated current alert retained');
    assert.ok(out.changes.resolved.some(i=>i.key==='other'),name+': unrelated recovery retained');
  } finally { rmSync(tmp,{recursive:true,force:true}); }
}
console.log('PASS real hourly job, isolated fixtures (' + cases.length + ' cases)');
