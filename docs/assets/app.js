import bundle from '../data/bundle.js';
import * as core from './core.js';
import { FORMS, card, form, formName, formNeeded } from './forms.js';

const { data, ui } = bundle;
const KEY = 'dcc:v1';
const root = document.documentElement;
const $ = (s, from = document) => from.querySelector(s);
const $$ = (s, from = document) => [...from.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: the page works, it just forgets */ } } };

const TABS = ['list', 'forms', 'dates', 'diff', 'report', 'sources'];
const UP = 'https://cdn.nca.gov.sa/api/files/public/upload/';
const LINKS = { src_ar: `${UP}32bf3911-3c6d-4802-af66-773c2174aee5_DCC-.pdf`, src_en: `${UP}1c2cfb9c-7788-4549-9f29-f337500f1787_Data-Cybersecurity-Controls-.pdf`, src_page: 'https://nca.gov.sa/ar/regulatory-documents/controls-list/dcc/', src_fine: 'https://nca.gov.sa/ar/news/cybersecurity-violations/' };
const FINES = [['15,000', '60,000'], ['30,000', '100,000'], ['200,000', '1,000,000'], ['1,000,000', '5,000,000']];

let a = core.emptyAssessment();
try { a = core.clean(data, JSON.parse(store.get(KEY))); } catch { /* a damaged save starts empty */ }
const want = new URLSearchParams(location.search).get('lang');
let lang = want === 'en' || want === 'ar' ? want : store.get('dcc:lang') === 'en' ? 'en' : 'ar';
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'list';
let show = 'must';
let query = '';
const opened = new Set();

const all = core.units(data);
const t = (k, v = {}) => ui[k][lang].replace(/\{(\w+)\}/g, (_, x) => v[x]);
// Control numbers read left to right, also inside an Arabic sentence.
const ids = (s) => esc(s).replace(/\d+(?:-\d+){2,}/g, '<span class="num">$&</span>');
const num = (s) => `<span class="num">${esc(s)}</span>`;
const level = () => a.entity.level;
const st = (id) => (core.answers(a)[id] || {}).status;
const closed = (u) => ['done', 'na'].includes(st(u.id));
const words = () => Object.fromEntries(Object.keys(ui).map((k) => [k, ui[k][lang]]));
const save = () => store.set(KEY, JSON.stringify(a));
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const sub = (id) => data.subdomains.find((s) => s.id === id);

// Arabic counts: 3 to 10 take the plural, 11 to 99 the accusative, 100 and up start again.
function word(n) {
  if (lang === 'en') return `mandatory ${n === 1 ? 'requirement' : 'requirements'}`;
  const r = n % 100;
  return r >= 3 && r <= 10 ? 'متطلبات ملزمة' : r >= 11 ? 'متطلبا ملزما' : 'متطلب ملزم';
}

function flash(text) {
  const f = $('#flash'); f.textContent = text; f.classList.add('on');
  clearTimeout(flash.t); flash.t = setTimeout(() => f.classList.remove('on'), 2400);
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const l = Object.assign(document.createElement('a'), { href: url, download: name });
  l.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function chrome() {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const [id, k] of [['t-title', 'title'], ['t-edition', 'edition'], ['ask', 'ask_h'], ['lead', 'lead'], ['l-level', 'level'], ['l-consult', 'consult'], ['skip', 'skip'], ['f-1', 'indep'], ['f-2', 'private'], ['f-code', 'code']]) $(`#${id}`).textContent = t(k);
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  $('#lang').lang = lang === 'ar' ? 'en' : 'ar';
  $('#theme').setAttribute('aria-label', t('theme'));
  $('#level').innerHTML = core.LEVELS.map((v) => `<label><input type="radio" name="level" value="${v}" ${level() === v ? 'checked' : ''}><span>${t(`lv_${v}`)}</span></label>`).join('');
  $('#consult').checked = a.entity.consult;
  $('#tabs').setAttribute('aria-label', t('tabs'));
  $('#tabs').innerHTML = TABS.map((k) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-controls="main" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${t(`t_${k}`)}</button>`).join('');
}

function answer() {
  const list = core.binding(data, a.entity);
  $('#answer').innerHTML = (level() ? `<p class="count"><b>${list.length}</b><span>${word(list.length)}</span></p><p>${t('made', { s: list.filter((u) => u.parent).length })}${'ST'.includes(level()) ? ` ${t('equal')}` : ''}</p><p>${t('each')}</p>` : `<p>${t('pick')}</p>`)
    + `<details class="fits"><summary>${t('fits')}</summary><p>${t('fits_1')}</p><p>${t('fits_2')}</p></details>`;
}

/* the board: each requirement is a line across the stages of the data's life that it protects */
function line(u) {
  const on = level() ? core.applies(u, a.entity) : true;
  const from = u.stages ? core.STAGES.indexOf(u.stages[0]) + 1 : 1; const to = u.stages ? core.STAGES.indexOf(u.stages.at(-1)) + 1 : 5;
  return `<i class="f${from} e${to} ${on ? st(u.id) || 'must' : 'off'}${u.stages ? '' : ' free'}"></i>`;
}
function board() {
  $('#board').innerHTML = `<div class="heads"><span></span><div>${core.STAGES.map((g) => `<p>${t(`g_${g}`)}</p>`).join('')}</div></div>`
    + data.subdomains.map((s) => {
      const us = all.filter((u) => u.sub === s); const left = us.filter((u) => core.applies(u, a.entity) && !closed(u)).length;
      return `<button type="button" class="line" data-go="${s.id}" aria-label="${s.id} ${esc(s[lang])}${left ? `${lang === 'ar' ? '،' : ','} ${t('left')} ${left}` : ''}"><span class="name">${s[`short_${lang}`]}</span><span class="track">${us.map(line).join('')}</span></button>`;
    }).join('')
    + `<ul class="key">${['must', ...(level() ? ['off'] : []), 'done', 'partial', 'missing', 'free'].map((k) => `<li><i class="${k}"></i>${t(`k_${k}`)}</li>`).join('')}</ul>`;
}

/* the list */
function visible(s) {
  const hit = query ? new Set(core.search(data, query)) : null;
  return all.filter((u) => {
    if (u.sub !== s || (hit && !hit.has(u.id))) return false;
    if (show === 'all' || !level()) return true;
    return core.applies(u, a.entity) && (show === 'must' || !closed(u));
  });
}
function progress(s) {
  const must = core.binding(data, a.entity).filter((u) => u.sub === s);
  if (!must.length) return '<small></small>';
  const n = must.filter((u) => st(u.id) === 'done').length;
  return `<small class="${n === must.length ? 'full' : ''}">${t('done_n', { n, m: must.length })}</small>`;
}
function unit(u) {
  const v = core.answers(a)[u.id] || {}; const on = core.applies(u, a.entity);
  const field = (f, label, max) => `<label>${label}<input data-f="${f}" data-u="${u.id}" value="${esc(v[f])}" maxlength="${max}"></label>`;
  const facts = [level() ? `<span class="${on ? 'm' : ''}">${t(on ? 'must' : 'not')}</span>` : '', on && u.every ? `<span class="m">${t(`e_${u.every[level()]}`)}</span>` : '', `<span>${t('page', { n: u[`page_${lang}`] })}</span>`, u.ecc ? `<span>${ids(t('ecc', { n: u.ecc }))}</span>` : ''];
  return `<div class="ctl" id="c-${u.id}"><div class="t">${num(u.id)}<p>${ids(core.text(u, level(), lang))}</p><small>${facts.join('')}</small></div>`
    + (on ? `<div class="set" role="group" aria-label="${u.id}">${core.STATUSES.map((x) => `<button type="button" data-set="${u.id}" data-v="${x}" aria-pressed="${v.status === x}">${t(`st_${x}`)}</button>`).join('')}</div><div class="note">${field('owner', t('owner'), 200)}${field('evidence', t('ev_field'), 2000)}</div>` : '') + '</div>';
}
function topic(s) {
  return `<div class="inside"><p class="say">${s[`goal_${lang}`]}</p>${visible(s).map(unit).join('')}<div class="help"><h4>${t('evidence')}</h4><ul>${s.evidence.map((x) => `<li>${x[lang]}</li>`).join('')}</ul><p>${t('ours')}</p></div></div>`;
}
function rows() {
  $('#rows').innerHTML = data.domains.map((d) => {
    const list = data.subdomains.filter((s) => s.domain === d.id && visible(s).length);
    return list.length ? `<h3 class="dom">${d[lang]}</h3>${list.map((s) => `<details class="topic" id="s-${s.id}" data-s="${s.id}" ${opened.has(s.id) ? 'open' : ''}><summary>${num(s.id)}<b>${s[lang]}</b>${progress(s)}</summary>${opened.has(s.id) ? topic(s) : ''}</details>`).join('')}` : '';
  }).join('') || `<p class="say">${t('nothing')}</p>`;
}
const bar = (m) => `<div class="bar" aria-hidden="true">${[['', m.counts.done], ['p', m.counts.partial], ['m', m.counts.missing], ['n', m.counts.na]].map(([k, n]) => `<i class="${k}" data-w="${(n / m.total) * 100}"></i>`).join('')}</div>`;
const tally = (m, k) => `<dl>${['done', 'partial', 'missing', 'na', 'open'].map((x) => `<dt>${t(`${k}_${x}`)}</dt><dd>${m.counts[x]}</dd>`).join('')}</dl>`;
function side() {
  const box = $('#side');
  if (!level()) { box.innerHTML = `<p>${t('pick')}</p>`; return; }
  const m = core.evaluate(data, a);
  const left = data.subdomains.filter((s) => core.binding(data, a.entity).some((u) => u.sub === s && !closed(u))).slice(0, 4);
  box.innerHTML = `<div><p class="big">${m.percent ?? 0}%</p><p>${t('met')}</p>${bar(m)}${tally(m, 'st')}</div><p>${t('counted')}</p>`
    + `<div class="first"><h3>${left.length ? t('first') : ''}</h3>${left.length ? `<ul>${left.map((s) => `<li><a href="#s-${s.id}" data-go="${s.id}">${num(s.id)}<span>${s[lang]}</span></a></li>`).join('')}</ul>` : `<p>${t('all_met')}</p>`}</div>`;
  widths(box);
}
const widths = (box) => $$('[data-w]', box).forEach((i) => i.style.setProperty('width', `${i.dataset.w}%`));
const finder = () => `<div class="find"><input type="search" id="q" value="${esc(query)}" placeholder="${t('search')}" aria-label="${t('search')}"><div class="pick" role="group" aria-label="${t('filter')}">${['must', 'open', 'all'].map((k) => `<button type="button" data-show="${k}" aria-pressed="${show === k}">${t(`f_${k}`)}</button>`).join('')}</div></div>`;

const VIEWS = {
  list() { $('#main').innerHTML = `<div class="work"><div>${finder()}<div id="rows"></div></div><aside class="side" id="side"></aside></div>`; rows(); side(); },
  forms() {
    if (!level()) { $('#main').innerHTML = `<h2>${t('card_t')}</h2><p class="field">${t('pick')}</p>`; return; }
    const list = card(data, level(), lang);
    $('#main').innerHTML = `<h2>${t('card_t')}</h2><p class="say">${t('card_p')}</p><div class="pair"><label class="field">${t('entity')}<input id="entity" value="${esc(a.entity.name)}" maxlength="200" autocomplete="off"></label><button type="button" class="btn" data-form="card">${t('card_b')}</button></div>`
      + `<div class="paper"><h2>${t('level')}: ${t(`lv_${level()}`)}</h2><div class="cards">${list.map(([g, us]) => `<section><h3>${t(`g_${g}`)}</h3><ul>${us.map((x) => `<li>${x.text}${num(x.id)}</li>`).join('')}</ul></section>`).join('')}</div><p class="say last">${t('card_o')}</p></div>`
      + `<div class="noprint"><h2 class="next">${t('forms_t')}</h2><ul class="forms">${FORMS.filter((k) => k !== 'card').map((k) => `<li><div><b>${t(`fm_${k}`)}</b><p>${ids(t(formNeeded(data, k, level()) ? `fm_${k}_p` : 'fm_no'))}</p></div>${formNeeded(data, k, level()) ? `<button type="button" class="btn alt" data-form="${k}" aria-label="${t('fm_get')}: ${t(`fm_${k}`)}">${t('fm_get')}</button>` : ''}</li>`).join('')}</ul></div>`;
  },
  dates() {
    const start = a.start || today();
    const list = level() ? core.calendar(data, a, start) : [];
    $('#main').innerHTML = `<h2>${t('dates_t')}</h2><p class="say">${t('dates_p')}</p>`
      + (level() ? `<div class="pair"><label class="field">${t('start')}<input type="date" id="start" value="${start}"></label><button type="button" class="btn" data-do="ics">${t('ics')}</button></div>${'ST'.includes(level()) ? `<p class="say">${t('now_p')}</p>` : ''}`
        + `<table class="cal"><thead><tr><th scope="col">${t('c_when')}</th><th scope="col">${t('c_task')}</th><th scope="col">${t('c_every')}</th></tr></thead><tbody>${list.map((e, i) => `<tr><th scope="row">${list[i - 1]?.date === e.date ? '' : day(e.date)}</th><td>${e.unit.task[lang]} ${num(e.unit.id)}</td><td>${t(`e_${e.every}`)}</td></tr>`).join('')}</tbody></table>` : `<p class="field">${t('pick')}</p>`);
  },
  diff() {
    const row = (name, f) => `<tr><th scope="row">${name}</th>${core.LEVELS.map((l) => `<td data-h="${t(`lv_${l}`)}" class="${l === level() ? 'on' : ''}">${f(l)}</td>`).join('')}</tr>`;
    const n = (consult) => (l) => core.binding(data, { level: l, consult }).length;
    const adds = (l, k) => `<section class="add"><h3>${t(`add_${k}`)}</h3><ul>${all.filter((u) => u.levels === l).map((u) => `<li>${num(u.id)}<span>${ids(u[lang])}</span></li>`).join('')}</ul></section>`;
    $('#main').innerHTML = `<h2>${t('diff_t')}</h2><table class="diff"><thead><tr><td></td>${core.LEVELS.map((l) => `<th scope="col" class="${l === level() ? 'on' : ''}">${t(`lv_${l}`)}</th>`).join('')}</tr></thead><tbody>${row(t('diff_n'), n(false))}${row(t('diff_c'), n(true))}`
      + all.filter((u) => u.every).map((u) => row(`${u.task[lang]} ${num(u.id)}`, (l) => t(`e_${u.every[l]}`))).join('')
      + row(`${t('diff_b')} ${num('2-3-1-2')}`, (l) => t('ST'.includes(l) ? 'byod_2' : 'byod_1')) + row(`${t('diff_e')} ${num('2-5-1')}`, (l) => t({ P: 'enc_0', C: 'enc_1' }[l] || 'enc_2'))
      + `</tbody></table>${adds('CST', 'C')}${adds('ST', 'S')}`;
  },
  report() {
    const m = core.evaluate(data, a); const from = core.answers(a);
    const fact = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    $('#main').innerHTML = `<div class="row"><button type="button" class="btn" data-do="print">${t('print')}</button><button type="button" class="btn alt" data-do="save">${t('save')}</button><button type="button" class="btn alt" data-do="open">${t('open')}</button><button type="button" class="btn alt" data-do="csv">${t('csv')}</button><button type="button" class="btn bad" data-do="clear">${t('clear')}</button><input type="file" id="file" accept=".json,application/json" hidden></div>`
      + `<div class="paper"><h2>${t('rep_t')}</h2><p class="say">${t('edition')}</p><div class="facts">${fact(t('rep_for'), esc(a.entity.name) || t('rep_unset'))}${fact(t('rep_level'), level() ? t(`lv_${level()}`) : t('rep_unset'))}${fact(t('rep_date'), day(today()))}</div>`
      + (level() ? `<div class="scores"><div><p class="big">${m.percent ?? 0}%</p><p>${t('met')}</p>${bar(m)}</div></div>`
        + `<table class="rep"><thead><tr>${['c_control', 'c_text', 'c_status', 'c_owner', 'c_evidence'].map((k) => `<th scope="col">${t(k)}</th>`).join('')}</tr></thead><tbody>${core.binding(data, a.entity).map((u) => { const v = from[u.id] || {}; return `<tr><th scope="row">${num(u.id)}</th><td>${ids(core.text(u, level(), lang))}</td><td class="s-${v.status || 'open'}">${t(`st_${v.status || 'open'}`)}</td><td>${esc(v.owner)}</td><td>${esc(v.evidence)}</td></tr>`; }).join('')}</tbody></table>` : `<p>${t('pick')}</p>`)
      + `<p class="say last">${t('counted')} ${t('indep')}</p></div>`;
    widths($('#main'));
  },
  sources() {
    $('#main').innerHTML = `<div class="src"><section><h2>${t('src_t')}</h2><p class="say">${t('src_p')}</p><ul>${Object.entries(LINKS).map(([k, u]) => `<li><a href="${u}">${t(k)}</a></li>`).join('')}</ul></section>`
      + `<section><h3>${t('dif_h')}</h3><ul class="say">${['dif_1', 'dif_2', 'dif_3'].map((k) => `<li>${ids(t(k))}</li>`).join('')}</ul></section>`
      + `<section><h3>${t('fine_t')}</h3><p class="say">${t('fine_p')}</p><table class="fine"><thead><tr><th scope="col">${t('fine_size')}</th><th scope="col">${t('fine_from')}</th><th scope="col">${t('fine_to')}</th></tr></thead><tbody>${FINES.map(([x, y], i) => `<tr><th scope="row">${t(`size_${i + 1}`)}</th><td>${num(x)}</td><td>${num(y)}</td></tr>`).join('')}</tbody></table><p class="say">${t('fine_unit')}</p></section></div>`;
  },
};

function refresh() { answer(); board(); }
function view(k, move) {
  tab = k;
  $$('#tabs button').forEach((b) => { const on = b.dataset.tab === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  VIEWS[k]();
  if (move) { history.replaceState(null, '', `#${k}`); if ($('#tabs').getBoundingClientRect().top <= 0) scrollTo({ top: $('#main').getBoundingClientRect().top + scrollY - $('#tabs').offsetHeight }); }
}
function redraw(id, sel) {
  board(); side();
  const s = all.find((u) => u.id === id).sub; const box = $(`#s-${s.id}`);
  if (!visible(s).length) { rows(); ($('.topic summary') || $('#q')).focus({ preventScroll: true }); return; }
  $('summary small', box).outerHTML = progress(s);
  $('.inside', box).outerHTML = topic(s);
  ($(sel, box) || $('summary', box)).focus({ preventScroll: true });
}
function go(id) {
  const s = sub(id);
  query = ''; opened.add(id);
  if (!visible(s).length) show = 'all';
  view('list'); history.replaceState(null, '', '#list');
  $$('.line').forEach((c) => c.setAttribute('aria-current', c.dataset.go === id));
  const box = $(`#s-${id}`);
  box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('summary', box).focus({ preventScroll: true });
}

const DO = {
  print: () => print(),
  save() { download('dcc-assessment.json', JSON.stringify(a, null, 1), 'application/json'); flash(t('saved')); },
  open: () => $('#file').click(),
  csv() { download('dcc-register.csv', core.csv(data, a, lang, words()), 'text/csv'); flash(t('saved')); },
  ics() { download('dcc-dates.ics', core.ics(core.calendar(data, a, a.start || today()), level(), lang), 'text/calendar'); flash(t('saved')); },
  clear() { if (confirm(t('sure'))) { a = core.emptyAssessment(); opened.clear(); save(); chrome(); refresh(); view(tab); flash(t('cleared')); } },
};
function wordFile(kind) {
  const names = { level: t(`lv_${level()}`), stages: Object.fromEntries(core.STAGES.map((g) => [g, t(`g_${g}`)])) };
  download(formName(kind, level(), lang), form(kind, data, a.entity, lang, names), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); flash(t('saved'));
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, a[data-go]');
  if (!b) return;
  const d = b.dataset;
  if (d.tab) view(d.tab, true);
  else if (d.go) { e.preventDefault(); go(d.go); }
  else if (d.set) {
    const from = core.answers(a); const c = from[d.set] || (from[d.set] = {});
    if (c.status === d.v) delete c.status; else c.status = d.v;
    if (!Object.keys(c).length) delete from[d.set];
    save(); redraw(d.set, `[data-set="${d.set}"][data-v="${d.v}"]`);
  } else if (d.show) { show = d.show; view(tab); $(`[data-show="${show}"]`).focus({ preventScroll: true }); }
  else if (d.form) wordFile(d.form);
  else if (d.do) DO[d.do]();
  else if (b.id === 'lang') { lang = lang === 'ar' ? 'en' : 'ar'; store.set('dcc:lang', lang); chrome(); refresh(); view(tab); }
  else if (b.id === 'theme') { const now = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = now; store.set('dcc:theme', now); }
});
document.addEventListener('toggle', (e) => {
  const box = e.target;
  if (!box.matches?.('.topic')) return;
  if (box.open) { opened.add(box.dataset.s); if (!$('.inside', box)) box.insertAdjacentHTML('beforeend', topic(sub(box.dataset.s))); } else opened.delete(box.dataset.s);
}, true);
document.addEventListener('input', (e) => {
  const x = e.target; const d = x.dataset;
  if (x.id === 'q') { query = x.value; rows(); }
  else if (x.id === 'entity') { a.entity.name = x.value; save(); }
  else if (d.f) {
    const from = core.answers(a); const c = from[d.u] || (from[d.u] = {});
    if (x.value.trim()) c[d.f] = x.value; else delete c[d.f];
    if (!Object.keys(c).length) delete from[d.u];
    save();
  }
});
document.addEventListener('change', async (e) => {
  const x = e.target;
  if (x.id === 'consult') { a.entity.consult = x.checked; save(); refresh(); view(tab); }
  else if (x.name === 'level') { a.entity.level = x.value; save(); refresh(); view(tab); }
  else if (x.id === 'start' && x.value) { a.start = x.value; save(); view('dates'); $('#start').focus(); }
  else if (x.id === 'file' && x.files[0]) {
    try {
      const j = JSON.parse(await x.files[0].text());
      if (j.schema !== core.SCHEMA) throw new Error('schema');
      a = core.clean(data, j); save(); chrome(); refresh(); view(tab); flash(t('opened'));
    } catch { flash(t('badfile')); }
  }
});
document.addEventListener('keydown', (e) => {
  if (!e.target.matches?.('[role=tab]') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const step = (e.key === 'ArrowLeft') === (lang === 'ar') ? 1 : -1;
  const i = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
  view(TABS[i], true); $(`#tab-${TABS[i]}`).focus();
});

const theme = store.get('dcc:theme');
root.dataset.theme = theme === 'dark' || theme === 'light' ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
chrome(); refresh(); view(tab);
