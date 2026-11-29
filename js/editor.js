import { load } from '../vendor/asciidoctor.js';
import { buildLetter } from './letter.js';
import { previewDocument } from './preview.js';

const DRAFT_KEY = 'nextletter:draft';
const GUIDES_KEY = 'nextletter:guides';

const $ = (id) => document.getElementById(id);
const source = $('source');
const preview = $('preview');
const status = $('status');
const guidesBox = $('chk-guides');
const fileInput = $('file-input');

const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* ignore */ } },
};

const [css, screenCss, example] = await Promise.all([
  fetch('css/letter.css').then((r) => r.text()),
  fetch('css/preview.css').then((r) => r.text()),
  fetch('examples/beispiel.adoc').then((r) => r.text()),
]);
const pagedUrl = new URL('vendor/paged.polyfill.js', location.href).href;

let current = null;   // iframe on screen
let pending = null;   // iframe being rendered (hidden)
let renderSeq = 0;
let scrollRatio = 0;
let title = 'Brief';
let form = 'B';

function setStatus(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('error', isError);
}

async function render() {
  const seq = ++renderSeq;
  let letter;
  try {
    letter = await buildLetter(source.value, load);
  } catch (err) {
    setStatus(`AsciiDoc error: ${err.message}`, true);
    return;
  }
  if (seq !== renderSeq) return; // a newer render has started

  title = letter.title;
  form = letter.form;
  const frame = document.createElement('iframe');
  frame.title = 'Letter preview';
  frame.className = 'pending';
  frame.setAttribute('sandbox', 'allow-scripts allow-modals');
  frame.srcdoc = previewDocument(letter, { css, screenCss, pagedUrl, guides: guidesBox.checked });
  pending?.remove();
  pending = frame;
  preview.append(frame);
  setStatus('Rendering…');
}

window.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'letter-rendered' && pending && event.source === pending.contentWindow) {
    pending.contentWindow.postMessage({ type: 'scroll', ratio: scrollRatio }, '*');
    pending.classList.remove('pending');
    current?.remove();
    current = pending;
    pending = null;
    setStatus(`${msg.pages} page${msg.pages === 1 ? '' : 's'} · DIN 5008 form ${form}`);
  } else if (msg.type === 'letter-scroll' && current && event.source === current.contentWindow) {
    scrollRatio = msg.ratio;
  }
});

let timer;
source.addEventListener('input', () => {
  storage.set(DRAFT_KEY, source.value);
  clearTimeout(timer);
  timer = setTimeout(render, 400);
});

function fileName() {
  const base = title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
  return `${base || 'brief'}.adoc`;
}

function save() {
  const blob = new Blob([source.value], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function print() {
  current?.contentWindow.postMessage({ type: 'print' }, '*');
}

function setText(text) {
  source.value = text;
  storage.set(DRAFT_KEY, text);
  scrollRatio = 0;
  render();
}

$('btn-new').addEventListener('click', () => {
  if (source.value === example || confirm('Replace the current text with the example letter?')) setText(example);
});
$('btn-open').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (file) setText(await file.text());
  fileInput.value = '';
});
$('btn-save').addEventListener('click', save);
$('btn-print').addEventListener('click', print);

guidesBox.checked = storage.get(GUIDES_KEY) === '1';
guidesBox.addEventListener('change', () => {
  storage.set(GUIDES_KEY, guidesBox.checked ? '1' : '0');
  current?.contentWindow.postMessage({ type: 'guides', on: guidesBox.checked }, '*');
});

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  if (e.key === 's') { e.preventDefault(); save(); }
  if (e.key === 'p') { e.preventDefault(); print(); }
});

source.value = storage.get(DRAFT_KEY) ?? example;
render();
