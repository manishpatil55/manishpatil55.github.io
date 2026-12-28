// Puts the Beat the Lap game at /rl and adds what belongs to this site only: link previews and a way back here.
// The game's own repository stays free of all this. After building the game: node scripts/add-rl.mjs <path to its index.html>
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://manishpatil55.github.io';
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/add-rl.mjs <path to the game\'s index.html>');

const head = `<link rel="icon" href="/favicon.ico">
<link rel="canonical" href="${SITE}/rl/">
<meta property="og:type" content="website">
<meta property="og:title" content="Beat the Lap">
<meta property="og:description" content="Pick a real F1 circuit or draw your own, watch a driver teach itself from nothing, then race it.">
<meta property="og:url" content="${SITE}/rl/">
<meta property="og:image" content="${SITE}/rl/cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A yellow single-seater on track at Suzuka, under the words Beat 1:26.983">
<meta name="twitter:card" content="summary_large_image">
<style>
.maker { justify-self: end; align-self: end; padding: 8px 0; font-size: 15px; color: var(--ink); text-underline-offset: 4px; text-decoration-thickness: 1px; }
.maker:hover { color: var(--sun); }
@media (min-width: 901px) { .title, .maker { grid-area: 1 / 1 / 2 / -1; } }
@media (max-width: 900px) { .maker { justify-self: start; order: 4; } }
</style>
</head>`;
const credit = `<a class="maker" href="/">Made by Manish Patil</a>\n</main>`;

let page = readFileSync(source, 'utf8');
for (const [mark, text] of [['</head>', head], ['</main>', credit]]) {
  const at = page.indexOf(mark);
  if (at < 0) throw new Error(`The game no longer has a ${mark} to build on`);
  page = page.slice(0, at) + text + page.slice(at + mark.length);
}
const out = new URL('../public/rl/index.html', import.meta.url);
writeFileSync(out, page);
console.log(`Wrote public/rl/index.html, ${(page.length / 1024).toFixed(0)} KB`);
