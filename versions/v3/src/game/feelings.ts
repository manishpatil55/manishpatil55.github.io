/** Reads the faces in a video with FER (https://manishpatil55.github.io/fer/), which runs entirely in this browser. */
const HERE = 'manishpatil55.github.io';
const WORDS: Record<string, string> = { happiness: 'happy', surprise: 'surprised', neutral: 'neutral', sadness: 'sad', anger: 'angry', disgust: 'disgusted', fear: 'afraid', contempt: 'scornful' };

/** A face: what it shows, and the square around it in pixels of the video. x and y are its middle. */
export type Seen = { word: string; x: number; y: number; side: number };
type Reader = { look(video: HTMLVideoElement, ms: number): { faces: { expression: string; read: number; square: { x: number; y: number; side: number } }[] }; close(): void };
type Fer = { HOME: string; Reader: { open(o: { base: string; faces: number }): Promise<Reader> } };

/** Starts reading. `stopped` is asked again after loading, since that can take a while. Resolves to a function that ends it. */
export async function watch(video: HTMLVideoElement, tell: (faces: Seen[]) => void, stopped: () => boolean) {
  const src = location.hostname === HERE ? '/fer/embed.js' : `https://${HERE}/fer/embed.js`;
  const { Reader, HOME } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ src)) as Fer;
  if (stopped()) return () => undefined;
  const reader = await Reader.open({ base: HOME, faces: 4 });
  let timer = 0, last = -1, trouble = 0, over = false;
  const end = () => { if (over) return; over = true; clearTimeout(timer); reader.close(); };
  if (stopped()) { end(); return end; }
  const read = () => {
    timer = window.setTimeout(read, 40);
    if (document.hidden || video.readyState < 2 || video.currentTime === last) return;
    last = video.currentTime;
    try {
      const { faces } = reader.look(video, performance.now());
      tell(faces.filter((f) => f.read > 0).map((f) => ({ word: WORDS[f.expression] ?? f.expression, x: f.square.x, y: f.square.y, side: f.square.side })));
      trouble = 0;
    } catch { if (++trouble > 5) { end(); tell([]); } }
  };
  read();
  return end;
}
