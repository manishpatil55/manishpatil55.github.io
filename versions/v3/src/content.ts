import type { StaticImageData } from 'next/image';
import lap from './shots/beat-the-lap.jpg';
import drug from './shots/drug-detect.webp';
import fer from './shots/fer.jpg';
import pet from './shots/pet-health.webp';
import polly from './shots/polly.jpg';
import summarizer from './shots/smart-summarizer.webp';
import spindle from './shots/spindle.jpg';

export const EMAIL = 'manishpatil55@icloud.com';
export const RESUME = 'Manish_Kakulde_Resume.pdf';

export const LINKS = [
  { label: 'GitHub', href: 'https://github.com/manishpatil55' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/manishkakulde' },
  { label: 'Instagram', href: 'https://www.instagram.com/manishpatil.55' },
];

const repo = (name: string) => `https://github.com/manishpatil55/${name}`;

export type Project = {
  name: string;
  what: string;
  built: string;
  links: { label: string; href: string }[];
  shot?: { image: StaticImageData; alt: string };
};

/** The first three get the most room on the plain page. Every figure here comes from the matching repository. */
export const PROJECTS: Project[] = [
  {
    name: 'Beat the Lap',
    what: 'A driver teaches itself to race real Formula 1 circuits, or one you draw. Its brain starts as 3,986 random numbers, it crashes thousands of times, and all of it happens live in your browser. Then you race it.',
    built: 'Reinforcement learning written from scratch, WebAssembly and three.js',
    shot: { image: lap, alt: 'A yellow racing car leaving a corner at Suzuka, with the time to beat' },
    links: [{ label: 'Play it', href: '/rl/' }, { label: 'Code', href: repo('rl-racer') }],
  },
  {
    name: 'FER',
    what: 'Reads eight expressions on up to four faces, live in the browser, and the picture never leaves your device. I trained the model myself. It is right on 86% of 3,153 web photos it had never seen; my first version managed 57%.',
    built: 'PyTorch, ONNX, WebGPU and TypeScript',
    shot: { image: fer, alt: 'Two faces outlined by FER, one read as surprised and one as disgusted' },
    links: [{ label: 'Try it', href: '/fer/' }, { label: 'Code', href: repo('facial-expression-recognition') }],
  },
  {
    name: 'Polly Nomial',
    what: 'A pet parrot whose brain is a real language model. She hatches with random numbers in her head and speaks noise. Feed her text and she learns to talk, and every trick she picks up is a real idea from machine learning.',
    built: 'A transformer written from scratch in JavaScript and WebAssembly',
    shot: { image: polly, alt: 'Polly, a parrot with blue and purple feathers, saying: rain again. we landed on an island of spoons. the crew is happy.' },
    links: [{ label: 'Meet Polly', href: '/polly/' }],
  },
  {
    name: 'Drug Detect',
    what: 'Identifies a medicine from a photo, then explains its uses, dosage and side effects.',
    built: 'Gemini Vision, Flask and React',
    shot: { image: drug, alt: 'The home page of Drug Detect' },
    links: [{ label: 'Open the app', href: 'https://drug-detect-plus.vercel.app' }, { label: 'Code', href: repo('drug-detect-plus') }],
  },
  {
    name: 'Smart Summarizer',
    what: 'Shortens long documents with Gemini and shows which passage each point came from.',
    built: 'JavaScript and Gemini',
    shot: { image: summarizer, alt: 'The home page of Smart Summarizer' },
    links: [{ label: 'Open the app', href: 'https://smart-summarizer-pro.vercel.app' }, { label: 'Code', href: repo('smart-summarizer') }],
  },
  {
    name: 'PPE Detection',
    what: 'Watches a live camera for helmets, vests, gloves and glasses, and texts the site contact when one is missing. Trained on more than 8,500 images; helmets score 0.95 mAP50.',
    built: 'YOLOv11, Streamlit and Twilio',
    links: [{ label: 'Code', href: repo('PPE-Detection') }],
  },
  {
    name: 'AI Chat-Bot',
    what: 'A Gemini assistant that remembers the conversation, on a small FastAPI backend.',
    built: 'Python, FastAPI and Gemini',
    links: [{ label: 'Open the app', href: 'https://chat-bot-khaki-eta.vercel.app' }, { label: 'Code', href: repo('chat-bot') }],
  },
  {
    name: 'Spindle',
    what: 'Shows what I am listening to, live, on a desktop, a website or a README, in colours taken from the cover.',
    built: 'JavaScript, Node.js and SVG',
    shot: { image: spindle, alt: 'Two Spindle themes: a turntable and an Android music player' },
    links: [{ label: 'See the themes', href: 'https://spindle-widgets.vercel.app' }, { label: 'Code', href: repo('spindle') }],
  },
  {
    name: 'RK8',
    what: 'A retro games room in the browser: three emulator engines, 38 systems, anonymous instant play, openly licensed games only.',
    built: 'TypeScript, EmulatorJS, Ruffle and js-dos',
    links: [{ label: 'Code', href: repo('rk8') }],
  },
  {
    name: 'Pet Health',
    what: 'Vaccinations, medicines, vet visits and weight for every pet in the house, in one place.',
    built: 'TypeScript',
    shot: { image: pet, alt: 'The home page of Pet Health' },
    links: [{ label: 'Open the app', href: 'https://pet-health-red.vercel.app' }, { label: 'Code', href: repo('pet-health') }],
  },
  {
    name: 'LabBase',
    what: 'A spreadsheet-style workspace where clinics clean patient data before it reaches their database.',
    built: 'JavaScript and Python',
    links: [{ label: 'Code', href: repo('lab-base') }],
  },
];

export const CERTIFICATES = [
  'IBM Data Science Professional Certificate',
  'Google IT Automation with Python',
  'AWS Cloud Practitioner Essentials',
  'Google Cloud Fundamentals',
  'Python for Everybody, University of Michigan',
];
