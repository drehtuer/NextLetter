// Builds the HTML document shown in the (sandboxed) preview iframe.
// Paged.js paginates it; afterwards the page 1 parts are placed on the first
// sheet and the parent window is told that rendering is done.

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// JSON that is safe inside a <script> element.
function scriptJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

// Runs inside the iframe. Kept as a real function so it is easy to read;
// it is serialised with toString().
function frameScript(firstPage, screenCss, guides) {
  const root = document.documentElement;
  if (guides) root.classList.add('show-guides');

  const PAGE_WIDTH_PX = (210 / 25.4) * 96;
  function fit() {
    const zoom = Math.min(1.25, (window.innerWidth - 24) / PAGE_WIDTH_PX);
    root.style.setProperty('--preview-zoom', String(Math.max(0.2, zoom)));
  }
  fit();
  window.addEventListener('resize', fit);

  window.PagedConfig = {
    auto: true,
    after(flow) {
      const sheet = document.querySelector('.pagedjs_page .pagedjs_sheet');
      if (sheet) sheet.insertAdjacentHTML('beforeend', firstPage);
      const style = document.createElement('style');
      style.textContent = screenCss;
      document.head.append(style);
      const pages = document.querySelectorAll('.pagedjs_page').length;
      root.classList.toggle('single-page', pages === 1);
      parent.postMessage({ type: 'letter-rendered', pages }, '*');
    },
  };

  window.addEventListener('scroll', () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    parent.postMessage({ type: 'letter-scroll', ratio: max > 0 ? window.scrollY / max : 0 }, '*');
  }, { passive: true });

  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const msg = event.data || {};
    if (msg.type === 'print') window.print();
    if (msg.type === 'guides') root.classList.toggle('show-guides', !!msg.on);
    if (msg.type === 'scroll') {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, max * (msg.ratio || 0));
    }
  });
}

export function previewDocument(letter, { css, screenCss = '', pagedUrl, guides = false }) {
  return `<!doctype html>
<html lang="${escapeHtml(letter.lang)}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(letter.title)}</title>
<style>${css}</style>
<style>${letter.pageCss}</style>
<script>(${frameScript.toString()})(${scriptJson(letter.firstPage)}, ${scriptJson(screenCss)}, ${guides ? 'true' : 'false'});</script>
<script src="${escapeHtml(pagedUrl)}"></script>
</head>
<body>
${letter.body}
</body>
</html>`;
}
