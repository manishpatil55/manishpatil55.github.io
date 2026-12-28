// Puts Polly Nomial at /polly and adds what belongs to this site only: a description, link previews and a way back here.
// Polly's own project stays free of all this. After building her page: node scripts/add-polly.mjs <path to her index.html>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://manishpatil55.github.io';
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/add-polly.mjs <path to Polly\'s index.html>');

const text = 'A pet parrot whose brain is a real language model. Feed her text and watch her learn to talk, live in your browser.';
const head = `<meta name="description" content="${text}">
<link rel="icon" href="/favicon.ico">
<link rel="canonical" href="${SITE}/polly/">
<meta property="og:type" content="website">
<meta property="og:title" content="Polly Nomial">
<meta property="og:description" content="${text}">
<meta property="og:url" content="${SITE}/polly/">
<meta property="og:image" content="${SITE}/polly/cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Polly, a parrot with blue and purple feathers, on her perch. She says: day 78. rain again. we landed on an island of spoons. the crew is happy.">
<meta name="twitter:card" content="summary_large_image">
<style>
.maker { position: absolute; z-index: 2; top: 24px; right: 28px; padding: 10px 0; color: var(--ink); font-weight: 600; text-underline-offset: 4px; text-decoration-thickness: 2px; }
@media (max-width: 640px) { .maker { position: static; align-self: flex-start; margin: 0 16px 6px; } }
</style>
</head>`;
const credit = '<a class="maker" href="/">Made by Manish Patil</a>\n    <div class="talk">';

// a note for one search tool only; the plain description above says the same to everyone
let page = readFileSync(source, 'utf8').replace(/<meta name="[\w-]+:search"[^>]*>\n?/g, '');
for (const [mark, add] of [['</head>', head], ['<div class="talk">', credit]]) {
  const at = page.indexOf(mark);
  if (at < 0) throw new Error(`Polly's page no longer has a ${mark} to build on`);
  page = page.slice(0, at) + add + page.slice(at + mark.length);
}
const folder = new URL('../public/polly/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('index.html', folder), page);
console.log(`Wrote public/polly/index.html, ${(page.length / 1024).toFixed(0)} KB`);
