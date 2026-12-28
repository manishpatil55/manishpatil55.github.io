/** The words on a page of characters without the empty edges: no blank lines around it, no shared margin, no loose ends. */
export function trim(text: string) {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  const edge = Math.min(...lines.filter(Boolean).map((l) => l.length - l.trimStart().length));
  return lines.map((l) => l.slice(Number.isFinite(edge) ? edge : 0)).join('\n');
}

/** What to tell the visitor about how it went. */
export function outcome(saved: boolean, copied: boolean) {
  if (saved && copied) return 'Picture saved. The same view is on your clipboard as plain text, so you can paste it anywhere.';
  if (saved) return 'Picture saved. Your browser did not allow copying the text.';
  if (copied) return 'The view is on your clipboard as plain text. The picture could not be saved.';
  return 'Your browser did not allow saving or copying this view.';
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  const back = document.activeElement as HTMLElement | null, box = document.createElement('textarea');
  box.value = text;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.append(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
  box.remove();
  back?.focus({ preventScroll: true });
  return ok;
}

/**
 * Saves the view as a picture and copies it as text. Call it right after drawing, in the same breath:
 * the canvas is only sure to hold the picture until the browser shows it.
 */
export async function photo(canvas: HTMLCanvasElement, text: string, name: string): Promise<string> {
  // both start before the first wait, while the click that asked for them still counts
  const shot = new Promise<Blob | null>((ok) => { try { canvas.toBlob(ok, 'image/png'); } catch { ok(null); } });
  const words = trim(text);
  const copied = words ? copy(words) : Promise.resolve(false);
  const blob = await shot;
  if (blob) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/\.png$/i, '').replace(/[^\w\- ]+/g, '').trim() || 'side-quests'}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return outcome(!!blob, await copied);
}
