/**
 * A parrot who learns to talk by reading. She only ever does one thing: look at the last few letters and guess the
 * next one, from how often she has seen it follow. With nothing read, every letter is as likely as any other.
 * The bird in Polly Nomial does the same job with a transformer.
 */
const NOISE = 'abcdefghijklmnopqrstuvwxyz     ,.';

export class Parrot {
  private seen = new Map<string, Map<string, number>>();
  private text = '';
  letters = 0;
  meals = 0;
  /** How many letters back she can look. It grows as she reads. */
  get reach() { return Math.min(7, this.meals ? this.meals * 2 - 1 : 0); }

  read(page: string) {
    const from = this.text.length;
    this.text += `${page.replace(/\s+/g, ' ').trim()} `;
    this.letters = this.text.length;
    this.meals++;
    for (let i = from; i < this.text.length; i++) {
      for (let k = 0; k <= 7 && k <= i; k++) {
        const key = this.text.slice(i - k, i);
        let next = this.seen.get(key);
        if (!next) { next = new Map(); this.seen.set(key, next); }
        next.set(this.text[i], (next.get(this.text[i]) ?? 0) + 1);
      }
    }
  }

  /** What she thinks comes after these letters, most likely first. */
  odds(before: string) {
    for (let k = Math.min(this.reach, before.length); k >= 0; k--) {
      const next = this.seen.get(before.slice(before.length - k));
      // with a single example she would only be repeating the page, so she looks at fewer letters instead
      if (next && (next.size > 1 || k <= 3)) {
        const all = [...next.values()].reduce((a, b) => a + b, 0);
        return [...next].map(([letter, n]) => ({ letter, chance: n / all })).sort((a, b) => b.chance - a.chance);
      }
    }
    return [...new Set(NOISE)].map((letter) => ({ letter, chance: 1 / 29 }));
  }

  say(length = 90, luck: () => number = Math.random) {
    if (!this.meals) return Array.from({ length: Math.floor(length * 0.6) }, () => NOISE[Math.floor(luck() * NOISE.length)]).join('').replace(/\s+/g, ' ').trim();
    const starts = [...this.text.matchAll(/(?:^|[.?!] )([A-Z])/g)].map((m) => m.index + m[0].length - 1);
    const s = starts[Math.floor(luck() * starts.length)] ?? 0;
    let out = this.text.slice(s, s + Math.max(1, this.reach - 1));
    while (out.length < length * 1.8) {
      let r = luck();
      const odds = this.odds(out);
      const pick = odds.find((o) => (r -= o.chance) <= 0) ?? odds[0];
      out += pick.letter;
      if (out.length > length * 0.7 && /[.?!]$/.test(out)) break;
    }
    return out.trim();
  }
}
