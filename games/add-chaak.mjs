// Puts the built Chaak game at /games/chaak and adds what belongs to this site only: link previews and a way back to the games page.
// The game's own repository stays free of all this. Usage: node games/add-chaak.mjs <the game's dist folder> <where it goes>
import { cpSync, readFileSync, writeFileSync } from 'node:fs';

const [, , from, to] = process.argv;
if (!from || !to) throw new Error('Usage: node games/add-chaak.mjs <the game\'s dist folder> <where it goes>');
const SITE = 'https://manishpatil55.github.io';
const head = `<link rel="canonical" href="${SITE}/games/chaak/">
<meta property="og:type" content="website">
<meta property="og:title" content="Chaak: make Indian pottery">
<meta property="og:description" content="Shape a pot on the wheel, cut it, paint it with a bamboo twig and fire it.">
<meta property="og:url" content="${SITE}/games/chaak/">
<meta property="og:image" content="${SITE}/games/chaak.jpg">
<meta name="twitter:card" content="summary_large_image">
<style>.more-games { color: inherit; padding: 12px; font-size: 18px; text-underline-offset: 4px; background: rgb(28 50 80 / .82); border-radius: 12px; }</style>
</head>`;
const back = `  <a class="more-games" href="/games/">More games</a>\n</main>`;

cpSync(from, to, { recursive: true });
let page = readFileSync(`${to}/index.html`, 'utf8');
for (const [mark, text] of [['</head>', head], ['</main>', back]]) {
  const at = page.indexOf(mark);
  if (at < 0) throw new Error(`The game no longer has a ${mark} to build on`);
  page = page.slice(0, at) + text + page.slice(at + mark.length);
}
writeFileSync(`${to}/index.html`, page);
console.log(`Chaak is in ${to}`);
