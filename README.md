# <img src="docs/mark.svg" width="36" height="36" alt="" align="center"> Saudi data cybersecurity controls

![Ten seconds of the tool: an invented entity picks the class of its data, assesses its requirements and downloads the handling card](docs/about/flow-en.gif)

See what DCC-1:2022 asks for your class of data at each stage of its life, assess it, and download the forms.

**[Open it](https://siteq8.github.io/Saudi-Data-Controls/)** | [How it works](https://siteq8.github.io/Saudi-Data-Controls/about/en/) | [بالعربية](#بالعربية)

The Data Cybersecurity Controls come from the National Cybersecurity Authority (NCA). They bind government entities in Saudi Arabia with their companies and affiliates, and private entities that own, operate or host critical national infrastructure. This toolkit has them in Arabic and English.

## What each class has to meet

| | Public | Confidential | Secret and top secret |
| --- | --- | --- | --- |
| Requirements | 14 | 36 | 46 |
| With a consultancy on a highly sensitive national project | 14 | 40 | 54 |
| Security patches | Monthly | Monthly | Immediately |
| Review of the privilege lists | Every year | Every year | Every three months |
| Configuration and hardening review | Every year | Every year | Every six months |
| Personal devices | Under MDM | Under MDM | Prohibited |
| Encryption level (NCS-1:2020, now NCS-2:2026) | Not set | Moderate | Advanced |

A requirement here is a subcontrol, or a main control that has none. The document has 19 main controls and 47 subcontrols. The Essential Cybersecurity Controls (ECC) have to be met as well.

## What it does

1. **Shows the life of the data in one picture.** Each requirement is a line across the stages it protects: create, store, share, use and dispose.
2. **Assesses each class on its own.** Mark each requirement as met, partly met, not met or not applicable, with an owner and where the evidence is. Each has its page in the NCA document and the ECC control it extends.
3. **Writes the forms.** Word files for a one-page handling card for staff, a data protection annex for contracts, a sharing log, and a log of disposal and secure erasure.
4. **Works out the dates.** Review intervals change with the class. The tool counts them and writes a calendar file.
5. **Reports.** Print the report, download the register for Excel, or save the assessment as a file.

The score counts a met requirement as 1 and a partly met one as half. What you have not assessed counts as not met, and what does not apply is left out.

Everything stays in the browser. There is no account and no tracking.

## Command line

Needs Node 18 or later and installs nothing else.

```
npx github:SiteQ8/Saudi-Data-Controls scope --data secret
```

| Command | What it does |
| --- | --- |
| `scope --data confidential` | How many requirements bind you |
| `list --data public` | The requirements |
| `show 2-6` | One topic, with suggested evidence |
| `init assessment.json --data secret --name "..."` | A new assessment file |
| `report assessment.json` | The result and what falls short |
| `form card --data secret` | A Word file: `card`, `contract`, `sharing` or `disposal` |
| `dates assessment.json --start 2027-01-03 --out dates.ics` | The calendar file |
| `serve` | The tool on your own computer |

Add `--consultancy` if you use one on a highly sensitive national project, and `--ar` for Arabic. The page and the command line read the same file.

## MCP server

Read-only, and it answers from the bundled data without opening a connection.

```json
{
  "mcpServers": {
    "dcc": { "command": "npx", "args": ["-y", "github:SiteQ8/Saudi-Data-Controls", "mcp"] }
  }
}
```

| Tool | What it returns |
| --- | --- |
| `dcc_scope` | The requirements for a class of data |
| `dcc_compare` | What changes between the four classes |
| `dcc_topic` | One topic in full |
| `dcc_search` | Requirements that match words in Arabic or English |
| `dcc_report` | Score, open work and dates of a saved assessment |

## Sources

| Source | Used for |
| --- | --- |
| [DCC-1:2022](https://nca.gov.sa/ar/regulatory-documents/controls-list/dcc/), NCA, Arabic and English | Numbers, titles, pages, classes, intervals and stages |
| [Schedule of violations and penalties](https://nca.gov.sa/ar/news/cybersecurity-violations/), NCA, October 2026 | The fines |

The wording of the requirements is our summary. The evidence, the handling card and the contract clauses are our suggestion, so have your legal department review the annex before you use it. The NCA's Arabic text is the reference. The Sources page of the tool lists where the document is inconsistent. See [NOTICE.md](NOTICE.md).

## Change it

The data is in `data/controls.json` and the page text in `data/ui.json`. After a change:

```
npm run build
npm test
```

## In my textbook

These controls are part of the chapter on laws and standards in [Cybersecurity in the Gulf](https://cyberingulf.3li.info/).

---

<div dir="rtl">

## بالعربية

![عشر ثوان من الأداة، تختار جهة مفترضة تصنيف بياناتها ثم تقيم متطلباتها وتنزل بطاقة التعامل](docs/about/flow.gif)

اعرف ما تطلبه DCC-1:2022 لتصنيف بياناتك في كل مرحلة من حياتها، ثم قيم ما عليك ونزل النماذج.

**[افتح الأداة](https://siteq8.github.io/Saudi-Data-Controls/)** | [شرح الأداة](https://siteq8.github.io/Saudi-Data-Controls/about/)

أصدرت الهيئة الوطنية للأمن السيبراني ضوابط الأمن السيبراني للبيانات للجهات الحكومية في السعودية وشركاتها والجهات التابعة لها، وللجهات الخاصة التي تملك بنية تحتية وطنية حساسة أو تشغلها أو تستضيفها، وهي هنا بالعربية والإنجليزية.

### ما يلزم كل تصنيف

| | عام | مقيد | سري وسري للغاية |
| --- | --- | --- | --- |
| عدد المتطلبات | 14 | 36 | 46 |
| ومع شركة استشارية في مشروع وطني عالي الحساسية | 14 | 40 | 54 |
| التحديثات الأمنية | كل شهر | كل شهر | فورا |
| مراجعة قوائم الصلاحيات | كل سنة | كل سنة | كل ثلاثة أشهر |
| مراجعة الإعدادات والتحصين | كل سنة | كل سنة | كل ستة أشهر |
| الأجهزة الشخصية | تحت نظام MDM | تحت نظام MDM | ممنوعة |
| مستوى التشفير حسب NCS-1:2020، وحلت محلها NCS-2:2026 | لم يحدد | الأساسي | المتقدم |

المتطلب هنا هو كل ضابط فرعي، ومعه كل ضابط أساسي ليس تحته ضوابط فرعية، وفي الوثيقة 19 ضابطا أساسيا و47 فرعيا، والضوابط الأساسية ECC لازمة معها.

### ما تفعله الأداة

1. **تعرض حياة البيانات في صورة واحدة** فيها كل متطلب خط يمتد على المراحل التي يحميها، من الإنشاء والتخزين إلى المشاركة والاستخدام والإتلاف.
2. **تقيم كل تصنيف وحده** وتسجل المسؤول ومكان الدليل، ومع كل متطلب صفحته في وثيقة الهيئة والضابط الذي يكمله من ECC.
3. **تكتب النماذج** بصيغة Word، وهي بطاقة التعامل للموظفين وملحق حماية البيانات للعقود وسجل المشاركة وسجل الإتلاف والحذف الآمن.
4. **تحسب المواعيد** بحسب مدة كل تصنيف وتضعها في ملف تقويم.
5. **تخرج التقرير** للطباعة والسجل لبرنامج Excel وملف التقييم لتكمله لاحقا.

يحسب المطبق كاملا والمطبق جزئيا نصفا، وما لم تقيمه يحسب غير مطبق، أما ما لا ينطبق فلا يدخل في الحساب.

يبقى كل شيء في متصفحك، فلا حساب ولا تتبع.

### سطر الأوامر وخادم MCP

أضف `--ar` إلى أي أمر من الأوامر أعلاه لتقرأ النتيجة بالعربية، وتجد إعداد خادم MCP وأدواته في القسم الإنجليزي.

### المصادر

الأرقام والعناوين والصفحات والمدد والمراحل من وثيقة الهيئة، والغرامات من جدول المخالفات والعقوبات الصادر في أكتوبر 2026، أما صياغة المتطلبات والأدلة وبطاقة التعامل وبنود الملحق فمن عملنا، والمرجع هو النص العربي للهيئة.

هذه الضوابط جزء من فصل الأنظمة والمعايير في كتابي [الأمن السيبراني في الخليج العربي](https://cyberingulf.3li.info/).

</div>

---

Made by [Ali AlEnezi](https://3li.info/). MIT licence. Not affiliated with or endorsed by the NCA.
