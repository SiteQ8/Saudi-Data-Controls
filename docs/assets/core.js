// Scope, scoring, dates and exports. No DOM and no files, so the page, the command line and the MCP server share it.

export const SCHEMA = 'dcc-assessment/1';
export const STATUSES = ['done', 'partial', 'missing', 'na'];
export const LEVELS = ['P', 'C', 'S', 'T'];
export const STAGES = ['C', 'S', 'H', 'U', 'D'];
const VALUE = { done: 1, partial: 0.5, missing: 0 };

// What gets a result: every subcontrol, and every main control that has none.
const cache = new WeakMap();
export function units(data) {
  if (!cache.has(data)) {
    cache.set(data, data.subdomains.flatMap((sub) => sub.controls.flatMap((c) => (c.items || [c]).map((u) => ({
      ...u, ecc: c.ecc, sub, parent: c.items ? c : null, consult: c.id === '3-1-2',
    })))));
  }
  return cache.get(data);
}

// Control 3-1-2 is for entities that use a consultancy on a highly sensitive national project, so it is asked about.
export const applies = (u, e) => Boolean(e.level) && u.levels.includes(e.level) && (!u.consult || e.consult === true);
export const binding = (data, e) => units(data).filter((u) => applies(u, e));
// Subcontrol 2-3-1-2 says one thing for public and confidential data and another for the two secret classes.
export const text = (u, level, lang) => (u.alt && level && u.alt.levels.includes(level) ? u.alt : u)[lang];

export function emptyAssessment() {
  return { schema: SCHEMA, entity: { name: '', level: '', consult: false }, start: '', units: { P: {}, C: {}, S: {}, T: {} } };
}

// Reads a saved file and keeps only what belongs to it.
export function clean(data, input) {
  const out = emptyAssessment();
  if (!input || typeof input !== 'object') return out;
  const e = input.entity || {};
  out.entity.name = String(e.name || '').slice(0, 200);
  if (LEVELS.includes(e.level)) out.entity.level = e.level;
  out.entity.consult = e.consult === true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(input.start || '')) out.start = input.start;
  for (const l of LEVELS) for (const u of units(data)) {
    const v = ((input.units || {})[l] || {})[u.id];
    if (!v || typeof v !== 'object') continue;
    const keep = {};
    if (STATUSES.includes(v.status)) keep.status = v.status;
    for (const k of ['owner', 'evidence']) if (typeof v[k] === 'string' && v[k].trim()) keep[k] = v[k].slice(0, 2000);
    if (Object.keys(keep).length) out.units[l][u.id] = keep;
  }
  return out;
}

export function score(list, answers) {
  const n = { done: 0, partial: 0, missing: 0, na: 0, open: 0 };
  let sum = 0;
  for (const u of list) {
    const st = (answers[u.id] || {}).status;
    n[st || 'open'] += 1;
    if (st && st !== 'na') sum += VALUE[st];
  }
  // An unanswered unit counts as not met. Leaving it out would show a high figure on the first answer.
  const base = list.length - n.na;
  return { total: list.length, base, counts: n, percent: base ? Math.floor((sum / base) * 1000) / 10 : null };
}

// Each class of data has its own results: the same control can ask for a yearly review in one and a quarterly one in the next.
export const answers = (a) => a.units[a.entity.level] || {};
export const evaluate = (data, a) => score(binding(data, a.entity), answers(a));

/* dates */
const iso = (d) => d.toISOString().slice(0, 10);
export function addMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
}
// The document says "at least every", so a date on the weekend moves back to Thursday, never forward.
export function workday(day) {
  const d = new Date(`${day}T00:00:00Z`);
  const back = { 5: 1, 6: 2 }[d.getUTCDay()] || 0;
  d.setUTCDate(d.getUTCDate() - back);
  return iso(d);
}

// Every date of the coming year, and the first one of the tasks that come less often.
export function calendar(data, a, start) {
  const out = [];
  for (const u of binding(data, a.entity)) {
    const every = u.every && u.every[a.entity.level];
    if (every) for (let n = every; n <= Math.max(12, every); n += every) out.push({ date: workday(addMonths(start, n)), unit: u, every });
  }
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}

const ics1 = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
function foldLine(line) {
  // Lines of a calendar file hold 75 bytes, and Arabic letters take two.
  const out = []; let cur = ''; let n = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (n + b > 73) { out.push(cur); cur = ' '; n = 1; }
    cur += ch; n += b;
  }
  return [...out, cur].join('\r\n');
}
export function ics(events, level, lang, now = new Date()) {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SiteQ8//Saudi-Data-Controls//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const day = e.date.replace(/-/g, '');
    const next = new Date(`${e.date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
    lines.push('BEGIN:VEVENT', `UID:${e.unit.id}-${e.every}-${day}-${level}@dcc-1-2022`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${iso(next).replace(/-/g, '')}`,
      `SUMMARY:${ics1(`${e.unit.task[lang]} (${e.unit.id})`)}`, `DESCRIPTION:${ics1(text(e.unit, level, lang))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return `${[...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n')}\r\n`;
}

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export function csv(data, a, lang, w) {
  const e = a.entity; const from = answers(a);
  const rows = [[w.c_control, w.c_topic, w.c_text, w.c_page, w.c_ecc, w.c_every, w.c_must, w.c_status, w.c_owner, w.c_evidence]];
  for (const u of units(data)) {
    const v = from[u.id] || {}; const must = applies(u, e);
    rows.push([`\u200e${u.id}`, u.sub[lang], text(u, e.level, lang), u[`page_${lang}`], u.ecc && `\u200e${u.ecc}`, must && u.every ? w[`e_${u.every[e.level]}`] : '', w[must ? 'must' : 'not'], must ? w[`st_${v.status || 'open'}`] : '', v.owner, v.evidence]);
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export const fold = (s) => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
export function search(data, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return units(data).filter((u) => {
    const hay = fold([u.id, u.ar, u.en, u.alt ? `${u.alt.ar} ${u.alt.en}` : '', u.sub.ar, u.sub.en].join(' '));
    return words.every((x) => hay.includes(x));
  }).map((u) => u.id);
}
