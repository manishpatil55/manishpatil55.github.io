import drug from '@/shots/drug-detect.webp';
import fer from '@/shots/fer.jpg';
import pet from '@/shots/pet-health.webp';
import polly from '@/shots/polly.jpg';
import lap from '@/shots/beat-the-lap.jpg';
import summarizer from '@/shots/smart-summarizer.webp';
import type { Instrument } from './band';
import type { PlaceId } from './planet';

const repo = (name: string) => `https://github.com/manishpatil55/${name}`;

export type QuestId = 'dog' | 'helmet' | 'track' | 'radio' | 'easel' | 'computers' | 'arcade' | 'summary' | 'pill' | 'board' | 'robot' | 'telescope' | 'cinema' | 'rocket' | 'parrot' | 'boat';
export type Link = { label: string; href: string };
export type Quest = {
  id: QuestId;
  place: PlaceId;
  /** What the quest log says. */
  task: string;
  hint: string;
  /** The instrument that joins the soundtrack, and what to call it. */
  adds: Instrument;
  plays: string;
  card: { name: string; text: string; built?: string; links: Link[]; shot?: { src: string; width: number; height: number } };
};

/** Every figure here comes from the matching repository. */
export const QUESTS: Quest[] = [
  {
    id: 'track', place: 'track', task: 'Let six cars teach themselves to drive', hint: 'Press the button beside the circuit, then watch them crash.', adds: 'bass', plays: 'bass',
    card: { name: 'Beat the Lap', text: 'A driver teaches itself to race real Formula 1 circuits, or one you draw. Its brain starts as 3,986 random numbers, it crashes thousands of times, and all of it happens live in your browser. Then you race it.', built: 'reinforcement learning written from scratch, WebAssembly and three.js', shot: lap, links: [{ label: 'Play it', href: '/rl/' }, { label: 'Code', href: repo('rl-racer') }] },
  },
  {
    id: 'cinema', place: 'cinema', task: 'Get on the big screen', hint: 'It needs your camera. The picture never leaves your device.', adds: 'strings', plays: 'strings',
    card: { name: 'FER', text: 'Reads eight expressions on up to four faces, live in the browser. I trained the model myself. It is right on 86% of 3,153 web photos it had never seen; my first version managed 57%.', built: 'PyTorch, ONNX, WebGPU and TypeScript', shot: fer, links: [{ label: 'Try it', href: '/fer/' }, { label: 'Code', href: repo('facial-expression-recognition') }] },
  },
  {
    id: 'parrot', place: 'market', task: 'Teach the parrot to talk', hint: 'She sits on the roof of the tea stall.', adds: 'flute', plays: 'flute',
    card: { name: 'Polly Nomial', text: 'A pet parrot whose brain is a real language model. She hatches with random numbers in her head and speaks noise. Feed her text and she learns to talk, and every trick she picks up is a real idea from machine learning.', built: 'a transformer written from scratch in JavaScript and WebAssembly', shot: polly, links: [{ label: 'Meet Polly', href: '/polly/' }] },
  },
  {
    id: 'pill', place: 'pill', task: 'Scan the giant pill', hint: 'There may be side effects.', adds: 'tabla', plays: 'tabla',
    card: { name: 'Drug Detect', text: 'Identifies a medicine from a photo, then explains its uses, dosage and side effects.', built: 'Gemini Vision, Flask and React', shot: drug, links: [{ label: 'Open the app', href: 'https://drug-detect-plus.vercel.app' }, { label: 'Code', href: repo('drug-detect-plus') }] },
  },
  {
    id: 'summary', place: 'summary', task: 'Shorten the long read', hint: 'Hit the tower of pages. More than once.', adds: 'chords', plays: 'warm chords',
    card: { name: 'Smart Summarizer', text: 'Shortens long documents with Gemini and shows which passage each point came from.', built: 'JavaScript and Gemini', shot: summarizer, links: [{ label: 'Open the app', href: 'https://smart-summarizer-pro.vercel.app' }, { label: 'Code', href: repo('smart-summarizer') }] },
  },
  {
    id: 'helmet', place: 'helmet', task: 'Get the builder a helmet', hint: 'Spare helmets are on the wooden rack.', adds: 'claps', plays: 'claps',
    card: { name: 'PPE Detection', text: 'Watches a live camera for helmets, vests, gloves and glasses, and texts the site contact when one is missing. Trained on more than 8,500 images; helmets score 0.95 mAP50.', built: 'YOLOv11, Streamlit and Twilio', links: [{ label: 'Code', href: repo('PPE-Detection') }] },
  },
  {
    id: 'robot', place: 'robot', task: 'Ask the robot something', hint: 'It has a small stage of its own.', adds: 'bells', plays: 'bells',
    card: { name: 'AI Chat-Bot', text: 'A Gemini assistant that remembers the conversation, on a small FastAPI backend.', built: 'Python, FastAPI and Gemini', links: [{ label: 'Open the app', href: 'https://chat-bot-khaki-eta.vercel.app' }, { label: 'Code', href: repo('chat-bot') }] },
  },
  {
    id: 'radio', place: 'radio', task: 'Tune the giant radio', hint: 'You can hear it from the road.', adds: 'hats', plays: 'hi-hats',
    card: { name: 'Spindle', text: 'Shows what I am listening to, live, on a desktop, a website or a README, in colours taken from the cover. The radio and the music box in the corner are wired to it.', built: 'JavaScript, Node.js and SVG', links: [{ label: 'See the themes', href: 'https://spindle-widgets.vercel.app' }, { label: 'Code', href: repo('spindle') }] },
  },
  {
    id: 'arcade', place: 'arcade', task: 'Score five at Snake', hint: 'The cabinet is hard to miss.', adds: 'lead', plays: 'lead synth',
    card: { name: 'RK8', text: 'A retro games room in the browser: three emulator engines, 38 systems, anonymous instant play, openly licensed games only.', built: 'TypeScript, EmulatorJS, Ruffle and js-dos', links: [{ label: 'Code', href: repo('rk8') }] },
  },
  {
    id: 'telescope', place: 'telescope', task: 'Write your name in the stars', hint: 'On the dark side of the hill.', adds: 'pad', plays: 'slow pad',
    card: { name: 'How this planet is drawn', text: 'It is a 3D scene, rewritten as text up to sixty times a second. For every little cell, the graphics card compares the picture with all 95 ASCII characters and keeps the one whose shape fits best. No video, and nothing drawn in advance.', built: 'three.js and a text renderer written for this site', links: [{ label: 'See the code', href: repo('manishpatil55.github.io') }] },
  },
  {
    id: 'dog', place: 'dog', task: 'Pet the dog', hint: 'He is by the blue kennel.', adds: 'kick', plays: 'kick drum',
    card: { name: 'Pet Health', text: 'Vaccinations, medicines, vet visits and weight for every pet in the house, in one place.', built: 'TypeScript', shot: pet, links: [{ label: 'Open the app', href: 'https://pet-health-red.vercel.app' }, { label: 'Code', href: repo('pet-health') }] },
  },
  {
    id: 'easel', place: 'easel', task: 'Paint something', hint: 'It stays up on the easel for your next visit.', adds: 'marimba', plays: 'marimba',
    card: { name: 'I draw, too', text: 'Drawing is where I go when I am not at a keyboard. Your painting is saved in this browser only.', links: [{ label: 'My Instagram', href: 'https://www.instagram.com/manishpatil.55' }] },
  },
  {
    id: 'computers', place: 'home', task: 'Try another computer', hint: 'Three of them stand beside the résumé.', adds: 'arp', plays: 'chip arpeggio',
    card: { name: 'Mac, Linux and Windows', text: 'I use all three, so this planet runs on all three. Change it whenever you like with 1, 2 and 3.', links: [] },
  },
  {
    id: 'board', place: 'board', task: 'Read the notice board', hint: 'Everything that has no building yet.', adds: 'shaker', plays: 'shaker',
    card: { name: 'Everything else', text: 'The smaller and older projects.', links: [] },
  },
  {
    id: 'rocket', place: 'rocket', task: 'Land the booster', hint: 'One button. Slow down before the pad does it for you.', adds: 'fill', plays: 'a big drum fill',
    card: { name: 'Next stop, space', text: 'Rockets are the long-term plan. Until then I build things that see, talk and drive by themselves.', links: [{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/manishkakulde' }] },
  },
  {
    id: 'boat', place: 'lake', task: 'Float a paper boat', hint: 'Write something on it at the end of the jetty.', adds: 'harp', plays: 'harp',
    card: { name: 'Say hello', text: 'Your boat is on the lake. It stays in this browser, so if you want me to read it too, or you need someone who builds things like these, write to me.', links: [{ label: 'Email me', href: 'mailto:manishpatil55@icloud.com' }, { label: 'LinkedIn', href: 'https://www.linkedin.com/in/manishkakulde' }] },
  },
];
export const quest = (id: QuestId) => QUESTS.find((q) => q.id === id)!;

/** What hangs on the notice board. Descriptions stay as plain as what each repository says. */
export const NOTICES: { name: string; text: string; href: string }[] = [
  { name: 'LabBase', text: 'A spreadsheet-style workspace where clinics clean patient data before it reaches their database.', href: repo('lab-base') },
  { name: 'Drug Detect, first version', text: 'A prototype that sorts medicines into genuine, substandard or fake from spectral data.', href: repo('drug-detect') },
  { name: 'Attendance by face', text: 'Attendance with OpenCV and a CNN.', href: repo('attendance-management-with-cv2-and-cnn') },
  { name: 'RAMS', text: 'Inventory detection.', href: repo('RAMS') },
  { name: 'Version 2 of this site', text: 'The dark one that was here before the planet. Still online.', href: '/v2/' },
  { name: 'Version 1 of this site', text: 'Where it all started. Still online.', href: '/v1/' },
];

/** The robot's lines. It only says things that are true. */
export const ANSWERS: { ask: string; say: string }[] = [
  { ask: 'Who made this planet?', say: 'Manish Kakulde. AI and computer vision engineer, based in Pune. B.Tech in Computer Science, AI and ML, 2026.' },
  { ask: 'What is Manish good at?', say: 'Teaching computers to see, talk and drive. A face reader, a parrot with a language model in her head, and cars that learn by crashing.' },
  { ask: 'Is this planet a video?', say: 'No. It is 3D, drawn again up to sixty times a second. In Linux mode every little square is a real ASCII character. Go close and look.' },
  { ask: 'What does Manish do for fun?', say: 'Drawing, GTA, Minecraft, anime and music. Also rockets. That explains most of this place.' },
  { ask: 'Are you a real AI?', say: 'Me? I have five answers and you have now heard some of them. The real one runs on Gemini. Ask it instead.' },
];

/** What the parrot at the tea stall gets to read, one page at a time. All of it is text from this site. */
export const PAGES: { name: string; text: string }[] = [
  { name: 'the robot’s answers', text: ANSWERS.map((a) => a.say).join(' ') },
  { name: 'the notice board', text: NOTICES.map((n) => `${n.name}. ${n.text}`).join(' ') },
  { name: 'the AI projects', text: QUESTS.slice(0, 7).map((q) => q.card.text).join(' ') },
  { name: 'everything else', text: QUESTS.slice(7).map((q) => `${q.card.text} ${q.hint}`).join(' ') },
];
