// Turns an AsciiDoc letter into the pieces the preview needs:
//   - body:      the flowing content (subject + text), paginated by Paged.js
//   - firstPage: absolutely positioned DIN 5008 parts of page 1
//                (letterhead, address field, info block, fold/hole marks)
//
// The Asciidoctor `load` function is passed in, so this module works both in
// the browser (vendor/asciidoctor.js) and in Node (@asciidoctor/core).

// DIN 5008 geometry in mm, measured from the top left corner of an A4 page.
export const DIN_FORMS = {
  A: { addressTop: 27, infoTop: 32, subjectTop: 80.46, folds: [87, 192] },
  B: { addressTop: 45, infoTop: 50, subjectTop: 98.46, folds: [105, 210] },
};
export const HOLE_MARK = 148.5;

// Soft defaults (trailing "@"): the document may override or unset them,
// e.g. ":din-form: A" or ":foldmarks!:".
const DEFAULT_ATTRIBUTES = {
  'din-form': 'B@',
  foldmarks: '@',
  holemark: '@',
  lang: 'de@',
};

const LABELS = {
  de: { date: 'Datum', page: 'Seite', of: 'von' },
  en: { date: 'Date', page: 'Page', of: 'of' },
};

// Header attribute values are already HTML-escaped by Asciidoctor, so they
// can be inserted as-is. `|` separates lines.
function lines(value) {
  if (value === undefined || value === null || value === '') return [];
  return String(value).split('|').map((s) => s.trim()).filter(Boolean);
}

function formatToday(lang) {
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : lang, {
    day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());
}

// Plain text of an HTML fragment. Everything from a `<` up to the next `>` is
// dropped; an unterminated tag is dropped too, so no markup is left over.
function stripTags(html) {
  const [text, ...tags] = html.split('<');
  const rest = tags.map((s) => (s.includes('>') ? s.slice(s.indexOf('>') + 1) : ''));
  return [text, ...rest].join('')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

export async function buildLetter(source, load) {
  const doc = await load(source, {
    safe: 'secure',
    attributes: { ...DEFAULT_ATTRIBUTES, notitle: '' },
  });
  const attr = (name) => doc.getAttribute(name);

  const formKey = String(attr('din-form') || 'B').trim().toUpperCase() === 'A' ? 'A' : 'B';
  const form = DIN_FORMS[formKey];
  const lang = String(attr('lang') || 'de').slice(0, 2).toLowerCase();
  const labels = LABELS[lang] || LABELS.en;

  const sender = lines(attr('sender'));
  const contact = lines(attr('sender-contact'));
  const recipient = lines(attr('recipient'));
  const returnAddress = attr('return-address') || sender.join(' · ');
  const notice = lines(attr('notice'));
  const info = lines(attr('info')).map((line) => {
    const i = line.indexOf(':');
    return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : ['', line];
  });
  const date = attr('date') || formatToday(lang);
  const place = attr('place');
  const dateLine = place ? `${place}, ${date}` : date;

  const subjectHtml = doc.getDoctitle() || '';
  const title = stripTags(String(subjectHtml)) || 'Brief';

  let content = await doc.convert();
  // `<<<` (page break): replace the inline style with a class Paged.js honours.
  content = content.replace(/<div style="page-break-after: always;?"><\/div>/g,
    '<div class="page-break"></div>');

  const letterhead = sender.length || contact.length ? `
    <div class="din-letterhead">
      ${sender[0] ? `<div class="din-letterhead-name">${sender[0]}</div>` : ''}
      ${sender.length > 1 ? `<div>${sender.slice(1).join(' · ')}</div>` : ''}
      ${contact.length ? `<div>${contact.join(' · ')}</div>` : ''}
    </div>` : '';

  const infoRows = info.length
    ? [...info, [labels.date, dateLine]]
        .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')
    : '';
  const infoBlock = infoRows
    ? `<table class="din-info">${infoRows}</table>`
    : `<div class="din-info din-info-date">${dateLine}</div>`;

  const marks = [
    ...(doc.hasAttribute('foldmarks') ? form.folds.map((y) => `<div class="din-mark din-fold" style="top:${y}mm"></div>`) : []),
    ...(doc.hasAttribute('holemark') ? [`<div class="din-mark din-hole" style="top:${HOLE_MARK}mm"></div>`] : []),
  ].join('');

  const firstPage = `
    <div class="din-first-page din-form-${formKey.toLowerCase()}">
      ${letterhead}
      <div class="din-address" style="top:${form.addressTop}mm">
        <div class="din-zone">
          ${returnAddress ? `<div class="din-return">${returnAddress}</div>` : ''}
          ${notice.map((n) => `<div class="din-notice">${n}</div>`).join('')}
        </div>
        <div class="din-recipient">${recipient.map((l) => `<div>${l}</div>`).join('')}</div>
      </div>
      <div class="din-info-wrap" style="top:${form.infoTop}mm">${infoBlock}</div>
      ${marks}
    </div>`;

  const body = `
    ${subjectHtml ? `<h1 class="letter-subject">${subjectHtml}</h1>` : ''}
    <div class="letter-body">${content}</div>`;

  // Rules that depend on the form or language; appended after letter.css.
  const pageCss = `
    @page :first { margin-top: ${form.subjectTop}mm; }
    @page { @bottom-right { content: "${labels.page} " counter(page) " ${labels.of} " counter(pages); } }`;

  return { title, lang, form: formKey, body, firstPage, pageCss };
}
