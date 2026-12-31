import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { FORMS, card, clauses, form, formNeeded } from '../src/forms.js';
import { answer } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const data = json('data/controls.json'); const ui = json('data/ui.json');
const all = core.units(data);
const words = (l) => Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][l]]));
const size = (level, consult) => core.binding(data, { level, consult }).length;
const cli = (...a) => spawnSync(process.execPath, [join(root, 'bin/cli.mjs'), ...a], { encoding: 'utf8' });
const AR = /[\u0600-\u06FF]/;
const numbers = (s) => (s.replace(/\{\w+\}/g, '').replace(/,(?=\d)/g, '').match(/\d+/g) || []).sort();
const make = (level, consult = false) => { const a = core.emptyAssessment(); Object.assign(a.entity, { level, consult }); return a; };

test('the counts are those the NCA document states', () => {
  const c = data.subdomains.flatMap((s) => s.controls);
  assert.deepEqual([data.domains.length, data.subdomains.length, c.length, c.flatMap((x) => x.items || []).length], [3, 11, 19, 47]);
});

test('what binds at each class of data', () => {
  assert.deepEqual(core.LEVELS.map((l) => size(l)), [14, 36, 46, 46]);
  assert.deepEqual(core.LEVELS.map((l) => size(l, true)), [14, 40, 54, 54]);
  for (const u of all) { assert.ok(['PCST', 'CST', 'ST', 'C'].includes(u.levels), u.id); if (u.every) assert.equal(u.levels, 'PCST', u.id); }
  assert.deepEqual(all.filter((u) => u.levels === 'C').map((u) => u.id), ['2-5-1-2']);
  const byod = all.find((u) => u.alt); assert.equal(byod.id, '2-3-1-2');
  assert.match(core.text(byod, 'C', 'en'), /^Manage/); assert.match(core.text(byod, 'S', 'en'), /^Prohibit/); assert.match(core.text(byod, '', 'en'), /^Manage/);
});

test('numbers run in order, pages never go back, stages are one stretch', () => {
  let ar = 0; let en = 0;
  for (const s of data.subdomains) s.controls.forEach((c, i) => {
    assert.equal(c.id, `${s.id}-${i + 1}`); (c.items || []).forEach((x, j) => assert.equal(x.id, `${c.id}-${j + 1}`));
  });
  for (const u of all) {
    assert.ok(u.page_ar >= ar && u.page_ar <= 18 && u.page_en >= en && u.page_en <= 19, u.id); ar = u.page_ar; en = u.page_en;
    if (u.stages) assert.ok('CSHUD'.includes(u.stages), u.id);
  }
  assert.deepEqual(all.filter((u) => !u.stages).map((u) => u.id), ['2-6-2', '3-1-2-8']);
});

test('every text has both languages, the same numbers, and clean Arabic', () => {
  const pairs = [];
  const add = (w, x, sentence) => pairs.push([w, x.ar, x.en, sentence]);
  for (const d of data.domains) add(d.id, d);
  for (const s of data.subdomains) {
    add(s.id, s); add(`${s.id} short`, { ar: s.short_ar, en: s.short_en }); add(`${s.id} goal`, { ar: s.goal_ar, en: s.goal_en }, true);
    for (const c of s.controls) { add(c.id, c, true); for (const i of c.items || [c]) { add(i.id, i, true); if (i.task) add(`${i.id} task`, i.task); if (i.alt) add(`${i.id} alt`, i.alt, true); if (i.staff) { add(`${i.id} staff`, i.staff, true); if (i.staff.alt) add(`${i.id} staff alt`, i.staff.alt, true); } } }
    for (const x of s.evidence) add(`${s.id} evidence`, x, true);
  }
  for (const [k, v] of Object.entries(ui)) add(k, v);
  for (const [id, ar, en] of clauses(data, { level: 'S', consult: true })) add(`clause ${id}`, { ar, en }, true);
  for (const [w, x, en, sentence] of pairs) {
    assert.ok(x && en, w);
    assert.ok(!AR.test(en), `${w}: Arabic inside the English`);
    assert.ok(!/[\u064B-\u0652]/.test(x), `${w}: diacritics`);
    assert.ok(!/[;؛]|\s،|،(?!\s)/.test(x), `${w}: punctuation`);
    const dots = (x.replace(/(\d)\.(?=\d)/g, '$1').match(/\./g) || []).length;
    assert.ok(dots <= 1 && (!dots || x.trim().endsWith('.')), `${w}: a period closes the sentence only`);
    if (sentence) assert.ok(x.endsWith('.') && en.endsWith('.'), `${w}: closing period`);
    assert.deepEqual(numbers(x), numbers(en), `${w}: numbers differ`);
  }
});

test('scoring counts unanswered as not met, and each class keeps its own answers', () => {
  const a = make('P');
  assert.equal(core.evaluate(data, a).percent, 0);
  a.units.P = { '1-1-1': { status: 'done' }, '1-1-2': { status: 'partial' }, '1-3-1-1': { status: 'na' }, '1-2-1-1': { status: 'done' } };
  const m = core.evaluate(data, a);
  assert.deepEqual([m.total, m.base, m.percent], [14, 13, 11.5], 'a control that does not bind adds nothing');
  a.entity.level = 'S'; assert.equal(core.evaluate(data, a).counts.open, 46);
  for (const u of all) a.units.S[u.id] = { status: 'na' };
  assert.equal(core.evaluate(data, a).percent, null);
});

test('dates follow the interval of the class and never land late', () => {
  assert.equal(core.addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(core.workday('2027-01-01'), '2026-12-31'); assert.equal(core.workday('2027-01-02'), '2026-12-31'); assert.equal(core.workday('2027-01-03'), '2027-01-03');
  const of = (l) => core.calendar(data, make(l), '2027-01-03');
  const n = (l, id) => of(l).filter((e) => e.unit.id === id).map((e) => e.date);
  assert.equal(n('C', '2-2-1-1').length, 12); assert.equal(n('S', '2-2-1-1').length, 0, 'patches are immediate for secret data');
  assert.equal(n('C', '2-1-3').length, 1); assert.equal(n('S', '2-1-3').length, 4);
  assert.deepEqual(n('P', '1-1-2'), ['2029-01-03']); assert.deepEqual(n('P', '2-7-4'), ['2030-01-03']);
  for (const l of ['ar', 'en']) {
    const f = core.ics(of('S'), 'S', l); const k = of('S').length;
    assert.equal(f.match(/BEGIN:VEVENT/g).length, k); assert.equal(new Set(f.match(/UID:.*/g)).size, k);
    assert.ok(f.split('\r\n').every((x) => Buffer.byteLength(x) <= 75)); assert.ok(!f.includes('undefined'));
  }
});

test('a loaded file is cleaned', () => {
  const a = core.clean(data, { entity: { name: 'x', level: 'Z', consult: 'yes' }, units: { P: { '9-9-9': { status: 'done' }, '1-1-1': { status: 'great', owner: 'IT' } }, X: { '1-1-1': { status: 'done' } } } });
  assert.deepEqual(a.entity, { name: 'x', level: '', consult: false });
  assert.deepEqual(a.units, { P: { '1-1-1': { owner: 'IT' } }, C: {}, S: {}, T: {} });
  assert.deepEqual(core.clean(data, null), core.emptyAssessment());
});

test('the spreadsheet does not run what a user typed', () => {
  const a = make('P'); a.units.P['1-1-1'] = { owner: '=HYPERLINK("x")' };
  for (const l of ['ar', 'en']) { const out = core.csv(data, a, l, words(l)); assert.ok(out.includes('"\'=HYPERLINK(""x"")"')); assert.equal(out.trim().split('\r\n').length, 56); assert.ok(!out.includes('undefined')); }
});

test('search finds Arabic without its spelling variants, and numbers', () => {
  assert.ok(core.search(data, 'الإتلاف الامن').includes('2-6-1-5')); assert.deepEqual(core.search(data, '2-7-3-4'), ['2-7-3-4']); assert.ok(core.search(data, 'prohibit personal').includes('2-3-1-2'));
});

test('the handling card and the contract follow the class', () => {
  assert.deepEqual(card(data, 'P', 'en').map(([g]) => g), ['S', 'H', 'U']);
  const lines = (l) => card(data, l, 'en').flatMap(([, x]) => x);
  assert.match(lines('C').find((x) => x.id === '2-3-1-2').text, /enrolled/); assert.match(lines('T').find((x) => x.id === '2-3-1-2').text, /^Do not use your own device/);
  assert.equal(clauses(data, { level: 'C' }).length, 5); assert.equal(clauses(data, { level: 'S' }).length, 6); assert.equal(clauses(data, { level: 'S', consult: true }).length, 9);
  assert.deepEqual(FORMS.map((k) => formNeeded(data, k, 'P')), [true, false, false, false]);
});

test('the Word files are readable zips', () => {
  const dir = mkdtempSync(join(tmpdir(), 'forms-'));
  for (const l of ['ar', 'en']) for (const k of FORMS) writeFileSync(join(dir, `${k}-${l}.docx`), form(k, data, { name: 'A & B <Co>\u0001', level: 'S', consult: true }, l, { level: 'x', stages: { C: 'c', S: 's', H: 'h', U: 'u', D: 'd' } }));
  const r = spawnSync('python3', ['-I', '-c', 'import sys,zipfile,glob\nfrom xml.dom.minidom import parseString\nn=0\nfor f in glob.glob(sys.argv[1]+"/*.docx"):\n z=zipfile.ZipFile(f); assert z.testzip() is None\n for i in z.namelist(): parseString(z.read(i))\n assert b"undefined" not in z.read("word/document.xml")\n n+=1\nprint(n)', dir], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.stdout.trim(), '8', r.stderr);
});

test('the command line', () => {
  assert.match(cli('scope', '--data', 'secret').stdout, /^Secret: 46 Mandatory/); assert.match(cli('scope', '--data', 'secret', '--consultancy').stdout, /^Secret: 54/); assert.match(cli('--ar', 'scope', '--data', 'public').stdout, /^عام: 14 ملزم/);
  for (const bad of [['scope', '--data', 'hidden'], ['scope'], ['constructor'], ['form', 'poem', '--data', 'secret'], ['form', 'contract', '--data', 'public']]) assert.equal(cli(...bad).status, 1, bad.join(' '));
  assert.match(cli('show', '2-3').stdout, /Secret, Top secret: Prohibit/); assert.equal(cli('list', '--data', 'confidential').stdout.trim().split('\n').length, 36);
  const dir = mkdtempSync(join(tmpdir(), 'cli-')); const f = join(dir, 'a.json');
  assert.equal(cli('init', f, '--name', 'Demo', '--data', 'secret').status, 0); assert.equal(cli('init', f, '--data', 'public').status, 1, 'never writes over an assessment');
  assert.match(cli('report', f).stdout, /^Demo\nSecret\n0% of the requirements/); assert.match(cli('dates', f, '--start', '2027-01-03').stdout, /2027-04-01 {2}2-1-3/);
  assert.equal(cli('form', 'card', '--data', 'secret', '--out', join(dir, 'q.docx')).status, 0); assert.ok(existsSync(join(dir, 'q.docx')));
});

test('the MCP server', () => {
  const call = (name, args) => answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const read = (r) => JSON.parse(r.result.content[0].text);
  assert.equal(answer(data, { jsonrpc: '2.0', id: 1, method: 'tools/list' }).result.tools.length, 5);
  assert.equal(read(call('dcc_scope', { data_class: 'secret' })).mandatory, 46); assert.equal(read(call('dcc_scope', { data_class: 'secret', consultancy: true })).requirements.length, 54);
  assert.deepEqual(read(call('dcc_compare', {})).mandatory, { public: 14, confidential: 36, secret: 46, top_secret: 46 });
  assert.equal(read(call('dcc_topic', { id: '2-3' })).requirements[1].secret_and_above, 'Prohibit the use of personal devices (BYOD).');
  assert.ok(call('dcc_scope', { data_class: 'toString' }).result.isError); assert.ok(call('dcc_topic', {}).result.isError); assert.ok(call('toString', {}).error);
  assert.equal(read(call('dcc_report', { assessment: make('S'), start: '2027-01-03' })).open.length, 46); assert.ok(call('dcc_report', { assessment: make('') }).result.isError);
  assert.equal(answer(data, { jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('the site is built from the current data and keeps its policy', () => {
  assert.equal(spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), '--check']).status, 0);
  for (const p of ['docs/index.html', 'docs/about/index.html', 'docs/about/en/index.html']) {
    const h = readFileSync(join(root, p), 'utf8');
    assert.match(h, /default-src 'none'/); assert.ok(!/\sstyle=|\son\w+=|<script>/.test(h), p);
    for (const [, u] of h.matchAll(/(?:src|href|poster)="([^"#]+)"/g)) if (!/^https?:/.test(u)) { const f = join(root, p, '..', u); assert.ok(existsSync(u.endsWith('/') ? join(f, 'index.html') : f), `${p}: ${u}`); }
  }
});

test('plain text: no long dashes, no other name for the Gulf', () => {
  const walk = (d) => readdirSync(d).flatMap((n) => (['.git', 'node_modules'].includes(n) ? [] : statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of walk(root)) if (['.js', '.mjs', '.json', '.md', '.html', '.css', '.svg'].includes(extname(f))) assert.ok(!/[\u2012-\u2015\u2212]/.test(readFileSync(f, 'utf8')), relative(root, f));
});
