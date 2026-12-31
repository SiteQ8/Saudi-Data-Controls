#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../src/core.js';
import { FORMS, form, formName, formNeeded } from '../src/forms.js';
import { serveMcp } from '../src/mcp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(readFileSync(join(root, 'data/controls.json'), 'utf8'));
const ui = JSON.parse(readFileSync(join(root, 'data/ui.json'), 'utf8'));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const bare = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return false; args.splice(i, 1); return true; };
const lang = bare('ar') ? 'ar' : 'en';
const consult = bare('consultancy');
const o = { data: flag('data'), out: flag('out'), start: flag('start'), name: flag('name') };
const [cmd = 'help', file] = args;
const t = (k, v = {}) => ui[k][lang].replace(/\{(\w+)\}/g, (_, x) => v[x]);
const die = (m) => { console.error(m); process.exit(1); };

const CLASSES = { public: 'P', confidential: 'C', secret: 'S', 'top-secret': 'T' };
if (o.data !== undefined && !Object.hasOwn(CLASSES, o.data)) die('--data is public, confidential, secret or top-secret');
if (o.start !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(o.start)) die('--start needs a date such as 2027-01-03');
const entity = { name: typeof o.name === 'string' ? o.name : '', level: CLASSES[o.data] || '', consult };
const needData = () => { if (!entity.level) die('Give --data. Run it without a command to see an example.'); };
const today = () => new Date().toISOString().slice(0, 10);
function load() {
  if (!file) die(`Give the assessment file: ${cmd} assessment.json`);
  let j; try { j = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { die(`${file}: ${e.message}`); }
  if (j.schema !== core.SCHEMA) die(t('badfile'));
  const a = core.clean(data, j);
  if (!a.entity.level) die(t('pick'));
  return a;
}
function sayScope(e) {
  const list = core.binding(data, e);
  console.log(`${t(`lv_${e.level}`)}: ${list.length} ${t('must')}\n${t('made', { s: list.filter((u) => u.parent).length })}\n${t('fits_2')}`);
}
function write(f, content) {
  if (existsSync(f)) die(`${f} is already there. Choose another name with --out.`);
  writeFileSync(f, content); console.log(`wrote ${f}`);
}

const commands = {
  help() {
    console.log(`Saudi Data Cybersecurity Controls, DCC-1:2022

  scope  --data secret                    how many requirements bind you
  list   [--data public]                  the requirements
  show   2-6                              one topic, with evidence
  init   assessment.json --data secret --name "..."
  report assessment.json                  the result and what is still open
  form   card --data secret [--name "..."] a Word file: ${FORMS.join(', ')}
  dates  assessment.json --start 2027-01-03 [--out dates.ics]
  serve                                   the tool on this computer
  mcp                                     the MCP server, over standard input and output

--data is public, confidential, secret or top-secret.
Add --consultancy if you use one on a highly sensitive national project, and --ar for Arabic.
The page and the command line read the same assessment file.`);
  },
  scope() { needData(); sayScope(entity); },
  list() {
    for (const u of core.units(data)) {
      if (entity.level && !core.applies(u, entity)) continue;
      console.log(`${u.id.padEnd(9)}${core.text(u, entity.level, lang)}${entity.level && u.every ? ` [${t(`e_${u.every[entity.level]}`)}]` : ''}`);
    }
  },
  show() {
    const s = data.subdomains.find((x) => x.id === file) || die(`No topic ${file || ''}. Topics run from 1-1 to 3-1.`);
    console.log(`${s.id} ${s[lang]}\n${s[`goal_${lang}`]}\n`);
    for (const u of core.units(data).filter((x) => x.sub === s)) {
      console.log(`  ${u.id}  ${u[lang]}\n    ${core.LEVELS.filter((l) => u.levels.includes(l)).map((l) => t(`lv_${l}`) + (u.every ? ` (${t(`e_${u.every[l]}`)})` : '')).join(lang === 'ar' ? '، ' : ', ')} | ${t('page', { n: u[`page_${lang}`] })}`);
      if (u.alt) console.log(`    ${core.LEVELS.filter((l) => u.alt.levels.includes(l)).map((l) => t(`lv_${l}`)).join(lang === 'ar' ? '، ' : ', ')}: ${u.alt[lang]}`);
    }
    console.log(`\n${t('evidence')}`); for (const x of s.evidence) console.log(`  ${x[lang]}`);
    console.log(`\n${t('ours')}`);
  },
  init() { needData(); write(file || 'assessment.json', `${JSON.stringify(core.clean(data, { entity }), null, 1)}\n`); sayScope(entity); },
  report() {
    const a = load(); const m = core.evaluate(data, a); const from = core.answers(a);
    if (a.entity.name) console.log(a.entity.name);
    console.log(`${t(`lv_${a.entity.level}`)}\n${m.percent ?? 0}% ${t('met')}`);
    for (const k of ['done', 'partial', 'missing', 'na', 'open']) console.log(`  ${t(`st_${k}`)}: ${m.counts[k]}`);
    for (const u of core.binding(data, a.entity)) { const s = (from[u.id] || {}).status; if (s === 'missing' || s === 'partial') console.log(`  ${u.id}  ${t(`st_${s}`)}  ${core.text(u, a.entity.level, lang)}`); }
  },
  form() {
    if (!FORMS.includes(file)) die(`Name the form: ${FORMS.join(', ')}`);
    needData();
    if (!formNeeded(data, file, entity.level)) die(t('fm_no'));
    const names = { level: t(`lv_${entity.level}`), stages: Object.fromEntries(core.STAGES.map((g) => [g, t(`g_${g}`)])) };
    write(typeof o.out === 'string' ? o.out : formName(file, entity.level, lang), form(file, data, entity, lang, names));
  },
  dates() {
    const a = load(); const list = core.calendar(data, a, o.start || a.start || today());
    if (typeof o.out === 'string') return write(o.out, core.ics(list, a.entity.level, lang));
    for (const e of list) console.log(`${e.date}  ${e.unit.id.padEnd(9)}${e.unit.task[lang]}`);
    console.log(`\n${t('dates_p')}`);
  },
  serve() {
    const docs = join(root, 'docs'); const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.gif': 'image/gif' };
    const s = createServer((q, r) => {
      let p; try { p = normalize(join(docs, decodeURIComponent(q.url.split('?')[0]))); } catch { r.writeHead(400); return r.end(); }
      if (p !== docs && !p.startsWith(docs.endsWith(sep) ? docs : docs + sep)) { r.writeHead(404); return r.end(); }
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
      if (!existsSync(p)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': types[extname(p)] || 'text/plain' }); createReadStream(p).pipe(r);
    });
    s.on('error', (e) => die(e.message));
    s.listen(Number(process.env.PORT) || 8080, '127.0.0.1', () => console.log(`http://127.0.0.1:${s.address().port}/  (Ctrl+C stops it)`));
  },
  mcp: () => serveMcp(data),
};
if (!Object.hasOwn(commands, cmd)) die(`Unknown command: ${cmd}. Run it without a command to see the list.`);
await commands[cmd]();
