// Builds the GitHub Pages site:
//   <out>/index.html   documentation, rendered from README.adoc
//   <out>/editor/      the letter editor
//
// Usage: node scripts/build-site.mjs [out-dir] [version]
//   out-dir  default: _site
//   version  e.g. the release tag (v1.0.0); default: "dev"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '@asciidoctor/core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, process.argv[2] || '_site');
const version = process.argv[3] || 'dev';

const EDITOR_FILES = ['index.html', 'css', 'js', 'vendor', 'examples'];

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'editor'), { recursive: true });

// Letter editor: copied as is, with the version in the toolbar.
for (const name of EDITOR_FILES) {
  cpSync(join(root, name), join(out, 'editor', name), { recursive: true });
}
const editorHtml = join(out, 'editor', 'index.html');
writeFileSync(editorHtml, readFileSync(editorHtml, 'utf8')
  .replace('<span class="version"></span>', `<span class="version">${version}</span>`));

// Documentation. The editor link points next door instead of to the
// absolute URL that GitHub's README view needs.
const doc = await load(readFileSync(join(root, 'README.adoc'), 'utf8'), {
  safe: 'safe',
  standalone: true,
  base_dir: root,
  attributes: {
    'editor-url': 'editor/',
    revnumber: version.replace(/^v(?=\d)/, ''), // "Version 1.0.0", not "Version V1.0.0"
    nofooter: '',
  },
});
writeFileSync(join(out, 'index.html'), await doc.convert());

console.log(`Built ${version} into ${out}`);
