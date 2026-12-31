// The Word files: a handling card for staff, a data protection annex for contracts, and the two logs the controls ask for.
import { docx, writer } from './docx.js';
import { units, binding, STAGES } from './core.js';

export const FORMS = ['card', 'contract', 'sharing', 'disposal'];
export const formName = (kind, level, lang) => `DCC-${kind}-${{ P: 'public', C: 'confidential', S: 'secret', T: 'top-secret' }[level]}-${lang}.docx`;
// Each form answers a control. Where the control does not bind, the form is not needed.
const NEEDS = { card: '1-3-1-6', contract: '3-1-1-2', sharing: '3-1-1-3', disposal: '2-6-1-5' };
export const formNeeded = (data, kind, level) => units(data).find((u) => u.id === NEEDS[kind]).levels.includes(level);

const FOOT = { ar: 'نموذج مبني على DCC-1:2022 وليس وثيقة صادرة عن الهيئة', en: 'A form based on DCC-1:2022. It is not a document of the Authority' };

// What an employee does with the data at each stage of its life.
export const card = (data, level, lang) => STAGES.map((stage) => [stage, units(data)
  .filter((u) => u.staff && u.staff.stage === stage && u.levels.includes(level) && !u.consult)
  .map((u) => ({ id: u.id, text: ((u.alt && u.alt.levels.includes(level) && u.staff.alt) || u.staff)[lang] }))]).filter(([, list]) => list.length);

const CLAUSES = [
  ['3-1-1-6', 'يستلم الطرف الثاني من البيانات ما يحتاجه العمل فقط، بعد تعتيمها أو مزجها متى أمكن ذلك.', 'The second party receives only the data the work needs, after masking or scrambling where possible.'],
  ['3-1-1-3', 'يسجل الطرفان كل مشاركة للبيانات ومبررها.', 'Both parties record each time data is shared, and why.'],
  ['3-1-1-1', 'لا يطلع على البيانات من موظفي الطرف الثاني إلا من اجتاز المسح الأمني.', 'Personnel of the second party see the data only after they pass security screening.'],
  ['3-1-1-4', 'لا ينقل الطرف الثاني البيانات خارج المملكة ولا يتيحها لمن هو خارجها قبل موافقة مكتوبة من الطرف الأول.', 'The second party does not move the data outside the Kingdom, or open it to anyone there, before the first party agrees in writing.'],
  ['3-1-1-5', 'يبلغ الطرف الثاني الطرف الأول فورا عن أي حادثة أمن سيبراني قد تؤثر على البيانات، على جهة الاتصال المذكورة أعلاه.', 'The second party reports at once any cybersecurity incident that may affect the data, to the contact named above.'],
  ['3-1-1-2', 'يحذف الطرف الثاني كل ما لديه من البيانات بشكل آمن عند انتهاء العقد أو إنهائه، ويسلم الطرف الأول ما يثبت الحذف.', 'When the contract ends or is terminated, the second party disposes securely of all the data it holds and gives the first party proof.'],
  ['3-1-2-2', 'يوقع كل موظف من الشركة الاستشارية يطلع على البيانات تعهدا بعدم الإفشاء.', 'Each member of the consultancy with access to the data signs a non-disclosure agreement.'],
  ['3-1-2-6', 'يعمل موظفو الشركة الاستشارية على البيانات في القاعة المغلقة المخصصة لهم وعلى أجهزة يملكها الطرف الأول.', 'Consultancy personnel work on the data in the closed room set aside for them, on devices the first party owns.'],
  ['3-1-2-8', 'لا يخرج موظفو الشركة الاستشارية من القاعة جهازا ولا وسيط تخزين ولا وثيقة، ولا يدخلون إليها أي جهاز إلكتروني.', 'Consultancy personnel take no device, storage media or document out of the room, and bring no electronic device into it.'],
];

const L = {
  ar: { no: 'الضابط', cls: 'تصنيف البيانات', entity: 'الجهة',
    card: { title: 'بطاقة التعامل مع البيانات', lead: 'تلخص هذه البطاقة ما على الموظف عند التعامل مع بيانات بهذا التصنيف، من إنشائها حتى إتلافها.', facts: ['للاستفسار والإبلاغ'], cols: ['المرحلة', 'ما على الموظف', 'الضابط'] },
    contract: { title: 'ملحق حماية البيانات', lead: 'يضاف هذا الملحق إلى العقد مع أي طرف خارجي يطلع على بيانات الجهة، وتراجعه الإدارة القانونية قبل توقيعه.', facts: ['الطرف الثاني', 'رقم العقد', 'البيانات محل المشاركة', 'جهة الاتصال للإبلاغ عن الحوادث'], cols: ['البند', 'الالتزام', 'الضابط'], sign: 'التوقيع', scols: ['الطرف', 'الاسم والصفة', 'التوقيع', 'التاريخ'], who: ['الطرف الأول', 'الطرف الثاني'] },
    sharing: { title: 'سجل مشاركة البيانات مع الأطراف الخارجية', lead: 'يسجل فيه كل ما تشاركه الجهة من بيانات مع أي طرف خارجي، والضابط 3-1-1-3 يطلب ذكر المبرر.', facts: ['المسؤول عن السجل'], cols: ['التاريخ', 'البيانات', 'الطرف الخارجي', 'المبرر', 'خارج المملكة؟', 'من وافق'] },
    disposal: { title: 'سجل الإتلاف والحذف الآمن', lead: 'يسجل فيه كل إتلاف لوسيط تخزين وكل حذف آمن قبل إعادة استخدامه، ويطلب الضابط 2-6-1-4 التحقق من التنفيذ، ونقترح أن يتحقق منه غير من نفذه.', facts: ['المسؤول عن السجل'], cols: ['التاريخ', 'الوسيط ورقمه', 'إتلاف أم حذف', 'الأداة أو الطريقة', 'من نفذ', 'من تحقق'] } },
  en: { no: 'Control', cls: 'Data class', entity: 'Entity',
    card: { title: 'Data handling card', lead: 'What an employee does with data of this class, from the day it is created until it is disposed of.', facts: ['Questions and reports'], cols: ['Stage', 'What you do', 'Control'] },
    contract: { title: 'Data protection annex', lead: 'Attach this annex to the contract with any third party that has access to the entity’s data. Have your legal department review it before anyone signs.', facts: ['Second party', 'Contract number', 'Data to be shared', 'Contact for reporting incidents'], cols: ['Clause', 'Commitment', 'Control'], sign: 'Signatures', scols: ['Party', 'Name and position', 'Signature', 'Date'], who: ['First party', 'Second party'] },
    sharing: { title: 'Log of data shared with third parties', lead: 'Record all data the entity shares with a third party. Subcontrol 3-1-1-3 asks for the justification.', facts: ['Log kept by'], cols: ['Date', 'Data', 'Third party', 'Justification', 'Outside the Kingdom?', 'Approved by'] },
    disposal: { title: 'Log of secure disposal and erasure', lead: 'Record each disposal of storage media and each secure erasure before reuse. Subcontrol 2-6-1-4 asks for verification, and we suggest that someone else does it.', facts: ['Log kept by'], cols: ['Date', 'Media and serial number', 'Disposed or erased', 'Tool or method', 'Done by', 'Verified by'] } },
};

export const clauses = (data, entity) => { const on = new Set(binding(data, entity).map((u) => u.id)); return CLAUSES.filter(([id]) => on.has(id)); };

// names: { level, stages: { C: '...' } } in the language of the form
export function form(kind, data, entity, lang, names) {
  const g = L[lang]; const w = g[kind]; const rtl = lang === 'ar'; const { p, table } = writer(rtl); const { level } = entity;
  let body = p(w.title, { style: 'Title' })
    + table([[g.entity, entity.name || ''], [g.cls, names.level], ...w.facts.map((f) => [f, ''])], [3000, 6500], false) + p(w.lead);
  const blank = (n) => Array.from({ length: n }, () => w.cols.map(() => ''));
  if (kind === 'card') body += table([w.cols, ...card(data, level, lang).flatMap(([s, list]) => list.map((x, i) => [i ? '' : names.stages[s], x.text, x.id]))], [1700, 6300, 1500]);
  else if (kind === 'contract') {
    body += table([w.cols, ...clauses(data, entity).map(([id, ar, en], i) => [String(i + 1), rtl ? ar : en, id])], [900, 7100, 1500])
      + p(w.sign, { style: 'Heading1' }) + table([w.scols, ...w.who.map((x) => [x, '', '', ''])], [1900, 3400, 2500, 1700]);
  } else body += table([w.cols, ...blank(16)], [1300, 2000, 1700, 1700, 1300, 1500]);
  return docx(body, { rtl, title: w.title, footer: FOOT[lang] });
}
