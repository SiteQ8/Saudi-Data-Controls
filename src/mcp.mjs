// A read-only MCP server over standard input and output. It answers from the bundled data and opens no connection.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import * as core from './core.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const NOTE = 'Independent summary of DCC-1:2022. The Arabic document of the National Cybersecurity Authority is the text that counts. The evidence and the staff card are suggestions of this toolkit.';
const str = (description) => ({ type: 'string', description });
const NAMES = { public: 'P', confidential: 'C', secret: 'S', top_secret: 'T' };
const DATA = { type: 'string', enum: Object.keys(NAMES), description: 'Class of the data' };
const CONSULT = { type: 'boolean', description: 'True if a consultancy works on a highly sensitive strategic project at the national level' };
const STAGE = { C: 'create', S: 'store', H: 'share', U: 'use', D: 'dispose' };

export function tools(data) {
  const all = core.units(data);
  const byClass = (f) => Object.fromEntries(Object.entries(NAMES).map(([k, l]) => [k, f(l)]));
  const flat = (u, level) => ({ id: u.id, topic: u.sub.en, topic_ar: u.sub.ar, text: core.text(u, level, 'en'), text_ar: core.text(u, level, 'ar'), page_ar: u.page_ar, page_en: u.page_en, extends_ecc: u.ecc || null, classes: Object.keys(NAMES).filter((k) => u.levels.includes(NAMES[k])), stages: u.stages ? [...u.stages].map((g) => STAGE[g]) : null,
    ...(u.alt && !level ? { secret_and_above: u.alt.en, secret_and_above_ar: u.alt.ar } : {}), ...(u.every ? { every_months: level ? u.every[level] : byClass((l) => u.every[l]) } : {}) });
  const check = (d) => { if (d !== undefined && !Object.hasOwn(NAMES, d)) throw new Error('data_class must be public, confidential, secret or top_secret'); return NAMES[d]; };
  return {
    dcc_scope: { description: 'The requirements that bind an entity for a class of data. every_months 0 means immediately', props: { data_class: DATA, consultancy: CONSULT }, need: ['data_class'],
      run: ({ data_class, consultancy }) => { const level = check(data_class); const list = core.binding(data, { level, consult: consultancy === true }); return { mandatory: list.length, requirements: list.map((u) => flat(u, level)), notes: ['A requirement here is a subcontrol, or a main control that has none.', 'The Essential Cybersecurity Controls (ECC) apply as well.'] }; } },
    dcc_compare: { description: 'What changes between the four classes of data: counts, intervals in months, personal devices', props: {}, run: () => ({ mandatory: byClass((level) => core.binding(data, { level }).length), mandatory_with_consultancy: byClass((level) => core.binding(data, { level, consult: true }).length), intervals: all.filter((u) => u.every).map((u) => ({ id: u.id, task: u.task.en, every_months: byClass((l) => u.every[l]) })), personal_devices: byClass((l) => core.text(all.find((u) => u.alt), l, 'en')) }) },
    dcc_topic: { description: 'One topic in full with suggested evidence', props: { id: str('Topic number such as 2-6') }, need: ['id'], run: ({ id }) => { const s = data.subdomains.find((x) => x.id === id); if (!s) throw new Error(`No topic ${id}. Topics run from 1-1 to 3-1.`); return { id: s.id, en: s.en, ar: s.ar, goal: s.goal_en, goal_ar: s.goal_ar, requirements: all.filter((u) => u.sub === s).map((u) => flat(u)), evidence: s.evidence }; } },
    dcc_search: { description: 'Requirements that match words in Arabic or English, or a number', props: { query: str('Words or a control number'), data_class: DATA }, need: ['query'], run: ({ query, data_class }) => { const level = check(data_class); const ids = new Set(core.search(data, query)); return all.filter((u) => ids.has(u.id) && (!level || u.levels.includes(level))).map((u) => flat(u, level)); } },
    dcc_report: { description: 'Score, open work and dates of an assessment saved by the page or the command line', props: { assessment: { type: 'object', description: 'The content of the saved file' }, start: str('The day the recurring work was last done, YYYY-MM-DD') }, need: ['assessment'],
      run: ({ assessment, start }) => {
        if (assessment.schema !== core.SCHEMA) throw new Error(`Expected a file with schema ${core.SCHEMA}`);
        if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error('start must be YYYY-MM-DD');
        const a = core.clean(data, assessment); const from = start || a.start; const got = core.answers(a);
        if (!a.entity.level) throw new Error('The file has no class of data');
        return { entity: a.entity, ...core.evaluate(data, a), open: core.binding(data, a.entity).filter((u) => !['done', 'na'].includes((got[u.id] || {}).status)).map((u) => u.id), dates: from ? core.calendar(data, a, from).map((e) => ({ date: e.date, id: e.unit.id, task: e.unit.task.en, every_months: e.every })) : [] };
      } },
  };
}
export function answer(data, m) {
  const T = tools(data);
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  if (m.id === undefined) return null;
  if (m.method === 'initialize') return ok({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'saudi-data-controls', version }, instructions: NOTE });
  if (m.method === 'ping') return ok({});
  if (m.method === 'tools/list') return ok({ tools: Object.entries(T).map(([name, x]) => ({ name, description: x.description, inputSchema: { type: 'object', properties: x.props, required: x.need || [] }, annotations: { readOnlyHint: true, openWorldHint: false } })) });
  if (m.method === 'tools/call') {
    const name = m.params?.name;
    if (!Object.hasOwn(T, name)) return bad(-32602, `Unknown tool ${name}`);
    const args = m.params.arguments || {};
    try {
      for (const k of T[name].need || []) if (args[k] === undefined || args[k] === null) throw new Error(`${k} is required`);
      return ok({ content: [{ type: 'text', text: JSON.stringify(T[name].run(args), null, 1) }] });
    } catch (e) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
  }
  return bad(-32601, `Unknown method ${m.method}`);
}

export function serveMcp(data) {
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return;
    let m; try { m = JSON.parse(line); } catch { process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}\n'); return; }
    const r = answer(data, m);
    if (r) process.stdout.write(`${JSON.stringify(r)}\n`);
  });
}
