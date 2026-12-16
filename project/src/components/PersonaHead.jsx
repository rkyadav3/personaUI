import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { speakableText } from '../../shared/speech.js';

/**
 * Photoreal talking 3D head for the Chat page.
 *  - Head: a LAM avatar .zip (skin.glb + offset.ply + animation.glb), drawn as 3D Gaussians by
 *    gaussian-splat-renderer-for-lam (MIT), vendored in /public/vendor/lam.
 *  - Voice: each answer is spoken by Gemini TTS on the server (POST /api/chat?channel=speech), with the
 *    voice and style the owner saved. Visitors download only that answer's audio, never a voice model.
 *  - Lip-sync: mouth shapes follow the text, timed across the audio, and the jaw follows the live loudness.
 */

const RENDERER_URL = '/vendor/lam/lam-renderer.module.js';

// While the head loads (and while an answer's audio is being made), say something silly.
export const COMING_LINES = [
  'Wait, I’m coming! 🏃', 'Just fixing my hair… 💇', 'Where did I put my glasses? 👓', 'Brushing my teeth, one sec! 🪥',
  'Practising my best smile… 😁', 'Warming up my vocal cords… 🎤', 'Almost there, don’t go anywhere! 🙏', 'Tying my shoelaces… 👟',
];
export const SPEAKING_LINES = ['Clearing my throat… 🎤', 'Let me say that out loud…', 'Taking a deep breath… 😮‍💨', 'Getting my voice ready…'];

const ARKIT = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight',
  'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight',
  'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft',
  'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower',
  'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight'];

// Mouth shapes (without the jaw, which follows the audio loudness)
const SHAPES = {
  PP: { mouthClose: 0.4, mouthPressLeft: 0.5, mouthPressRight: 0.5, mouthRollLower: 0.2 },
  FF: { mouthRollLower: 0.55, mouthUpperUpLeft: 0.2, mouthUpperUpRight: 0.2 },
  O: { mouthFunnel: 0.6, mouthPucker: 0.2 },
  U: { mouthPucker: 0.8, mouthFunnel: 0.4 },
  E: { mouthStretchLeft: 0.4, mouthStretchRight: 0.4, mouthSmileLeft: 0.18, mouthSmileRight: 0.18 },
  I: { mouthStretchLeft: 0.5, mouthStretchRight: 0.5, mouthSmileLeft: 0.25, mouthSmileRight: 0.25 },
  A: { mouthLowerDownLeft: 0.3, mouthLowerDownRight: 0.3, mouthUpperUpLeft: 0.1, mouthUpperUpRight: 0.1 },
  CH: { mouthFunnel: 0.45, mouthPucker: 0.3 },
  SS: { mouthStretchLeft: 0.35, mouthStretchRight: 0.35 },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Text -> timeline of mouth shapes, as fractions of the spoken duration (Latin letters; other scripts use loudness only). */
export function shapeTimeline(text) {
  const items = [];
  const t = String(text || '').toLowerCase();
  for (let i = 0; i < t.length; i++) {
    const c = t[i], two = t.slice(i, i + 2);
    let shape = null, weight = 0.8;
    if (/[.!?।]/.test(c)) { shape = 'REST'; weight = 4; }
    else if (/[,;:]/.test(c)) { shape = 'REST'; weight = 2; }
    else if (c === ' ') { shape = null; weight = 0.4; }
    else if (two === 'th') { shape = 'SS'; i++; }
    else if (two === 'ch' || two === 'sh') { shape = 'CH'; i++; }
    else if ('bmp'.includes(c)) shape = 'PP';
    else if ('fv'.includes(c)) shape = 'FF';
    else if (c === 'o') { shape = 'O'; weight = 1.3; }
    else if (c === 'u' || c === 'w') { shape = 'U'; weight = 1.2; }
    else if (c === 'e') { shape = 'E'; weight = 1.1; }
    else if (c === 'i' || c === 'y') { shape = 'I'; weight = 1.1; }
    else if (c === 'a') { shape = 'A'; weight = 1.3; }
    else if ('jgz'.includes(c)) shape = 'CH';
    else if ('sxc'.includes(c)) shape = 'SS';
    else if (/[a-z]/.test(c)) shape = null;
    else { shape = null; weight = 0.6; }
    items.push({ shape, weight });
  }
  const total = items.reduce((sum, item) => sum + item.weight, 0) || 1;
  let at = 0;
  return items.map(item => { const start = at / total; at += item.weight; return { shape: item.shape, start, end: at / total }; }).filter(item => item.shape);
}

// ---- page-wide state: one renderer, one audio player -------------------------------------------------
const face = { mouth: 1, cur: Object.fromEntries(ARKIT.map(name => [name, 0])), speaking: false, thinking: false, last: 0, blinkT: -1, nextBlink: 1.5, browT: 0, timeline: [], start: 0, duration: 0, level: 0 };
let live = null;                       // { url, holder, ready: Promise<renderer|null>, renderer, loaded }
let audioCtx = null, analyser = null, levels = null, source = null, request = null;
const listeners = new Set();
const notify = state => listeners.forEach(listener => listener(state));

function audio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 1024; analyser.connect(audioCtx.destination);
    levels = new Float32Array(analyser.fftSize);
  }
  return audioCtx;
}

/** Call from a click or key press (e.g. sending a message): browsers only allow sound after one. */
export function primeAudio() {
  try { audio().resume(); } catch { /* audio unavailable */ }
}

function loudness() {
  if (!analyser || !face.speaking) return 0;
  analyser.getFloatTimeDomainData(levels);
  let sum = 0;
  for (let i = 0; i < levels.length; i++) sum += levels[i] * levels[i];
  return Math.sqrt(sum / levels.length);
}

// Called by the renderer every frame. It rescales the returned object in place (motion config), so it must
// always get a fresh copy: returning shared state makes the weights compound until the head flies away.
function getExpressionData() {
  const now = performance.now(), dt = Math.min(0.05, (now - (face.last || now)) / 1000);
  face.last = now;
  const k = 1 - Math.exp(-dt * 22), cur = face.cur, target = {};
  if (face.speaking && audioCtx && face.duration > 0) {
    face.level += (clamp(loudness() * 6, 0, 1) - face.level) * (1 - Math.exp(-dt * 30));
    const progress = (audioCtx.currentTime - face.start) / face.duration;
    const item = face.timeline.find(entry => progress >= entry.start && progress < entry.end);
    const open = face.level;
    const strength = face.mouth;
    target.jawOpen = item?.shape === 'PP' ? 0.04 : item?.shape === 'REST' ? 0 : clamp((0.08 + open * 0.6) * strength, 0, 0.9);
    if (item && SHAPES[item.shape] && open > 0.04) for (const [name, weight] of Object.entries(SHAPES[item.shape])) target[name] = weight * clamp(0.5 + open, 0.5, 1) * (name === 'mouthClose' || name.startsWith('mouthPress') ? 1 : strength);
  }
  for (const name of ARKIT) {
    if (name.startsWith('eyeBlink') || name.startsWith('brow')) continue;
    cur[name] += (clamp(target[name] || 0, 0, 1) - cur[name]) * k;
  }
  face.nextBlink -= dt;
  if (face.nextBlink <= 0 && face.blinkT < 0) { face.blinkT = 0; face.nextBlink = 2 + Math.random() * 4; }
  let blink = 0;
  if (face.blinkT >= 0) { face.blinkT += dt; blink = face.blinkT < 0.16 ? Math.sin(Math.PI * face.blinkT / 0.16) : 0; if (face.blinkT >= 0.16) face.blinkT = -1; }
  cur.eyeBlinkLeft = cur.eyeBlinkRight = blink;
  face.browT += dt;
  const brow = face.speaking ? 0.12 * Math.max(0, Math.sin(face.browT * 2.3)) * (cur.jawOpen > 0.25 ? 1 : 0.4) : 0;
  cur.browInnerUp += (brow - cur.browInnerUp) * k;
  for (const name of ARKIT) cur[name] = clamp(cur[name] || 0, 0, 1);
  return { ...cur };
}
const getChatState = () => (face.speaking ? 'Responding' : face.thinking ? 'Thinking' : 'Idle');

function ensureRenderer(url, mount) {
  if (live && live.url === url) { mount.appendChild(live.holder); return live.ready; }
  if (live) { try { live.renderer?.dispose(); } catch { /* already gone */ } live.holder.remove(); live = null; }
  const holder = document.createElement('div');
  holder.className = 'persona-head-canvas';
  mount.appendChild(holder);
  const entry = { url, holder, renderer: null, loaded: false };
  entry.ready = (async () => {
    const { GaussianSplatRenderer } = await import(/* @vite-ignore */ RENDERER_URL);
    const renderer = await GaussianSplatRenderer.getInstance(holder, url, {
      getChatState, getExpressionData,
      cameraPosition: [0, 1.76, 0.6], cameraRotation: [-10, 0, 0],   // frame the head, not the whole body
      loadProgress: progress => { if (progress >= 1) { entry.loaded = true; notify({ loading: false }); } },
    });
    entry.renderer = renderer || null;
    return entry.renderer;
  })();
  live = entry;
  return entry.ready;
}

export function stopSpeaking() {
  request?.abort(); request = null;
  try { source?.stop(); } catch { /* not started */ }
  source = null; face.speaking = false; face.timeline = []; face.duration = 0;
  notify({ voice: false });
}

/**
 * Speaks one persona answer. `token` is the speech token /api/chat returned with that answer.
 * The signed-in owner may pass `voice`/`style` to hear unsaved settings (preview / Test voice).
 */
export async function playSpeech({ slug, text, token, voice, style, speed }) {
  const spoken = speakableText(text);
  if (!spoken || !slug) return;
  stopSpeaking();
  const controller = new AbortController(); request = controller;
  notify({ voice: true });
  try {
    const response = await fetch('/api/chat?channel=speech', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ slug, text, ...(token ? { token } : {}), ...(voice ? { voice } : {}), ...(typeof style === 'string' ? { style } : {}), ...(Number.isFinite(speed) ? { speed } : {}) }),
    });
    if (!response.ok) {
      let message = 'The voice is unavailable right now.';
      try { message = (await response.json()).error || message; } catch { /* not JSON */ }
      throw new Error(message);
    }
    const context = audio();
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (request !== controller) return;           // a newer answer took over
    try { await context.resume(); } catch { /* blocked until the next click */ }
    source = context.createBufferSource(); source.buffer = buffer; source.connect(analyser);
    face.timeline = shapeTimeline(spoken); face.duration = buffer.duration; face.start = context.currentTime + 0.05; face.speaking = true;
    source.onended = () => { if (request === controller) { face.speaking = false; request = null; source = null; } };
    notify({ voice: false });
    source.start(face.start);
  } catch (error) {
    if (request === controller) { request = null; notify({ voice: false }); }
    if (error?.name !== 'AbortError') throw error;
  }
}

function Loader({ lines }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * lines.length));
  useEffect(() => {
    const timer = setInterval(() => setIndex(current => (current + 1) % lines.length), 1900);
    return () => clearInterval(timer);
  }, [lines]);
  return <p className="persona-head-loader" role="status"><span key={index} className="persona-head-loader-text">{lines[index]}</span><span className="persona-head-dots" aria-hidden="true"><i /><i /><i /></span></p>;
}

const PersonaHead = forwardRef(function PersonaHead({ url, slug, mode = 'idle', voice, style, speed, mouth = 1 }, ref) {
  const mount = useRef(null);
  const [loading, setLoading] = useState(() => !(live?.url === url && live.loaded));
  const [failed, setFailed] = useState(false), [voicing, setVoicing] = useState(false), [notice, setNotice] = useState('');

  useEffect(() => {
    const listener = state => {
      if ('loading' in state) setLoading(state.loading);
      if ('voice' in state) setVoicing(state.voice);
    };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);

  useEffect(() => {
    const node = mount.current;
    let alive = true;
    setFailed(false);
    setLoading(!(live?.url === url && live.loaded));
    ensureRenderer(url, node)
      .then(renderer => { if (alive) { setFailed(!renderer); if (!renderer || live?.loaded) setLoading(false); } })
      .catch(() => { if (alive) { setFailed(true); setLoading(false); } });
    return () => {
      alive = false;
      stopSpeaking();
      if (live && live.holder.parentNode === node) node.removeChild(live.holder);   // keep the renderer for the next visit
    };
  }, [url]);

  useEffect(() => { face.thinking = mode === 'thinking'; }, [mode]);
  useEffect(() => { face.mouth = clamp(Number(mouth) || 1, 0.3, 1.6); }, [mouth]);

  useImperativeHandle(ref, () => ({
    speak: (text, token) => {
      setNotice('');
      return playSpeech({ slug, text, token, voice, style, speed }).catch(error => setNotice(error.message));
    },
    stop: stopSpeaking,
  }), [slug, voice, style, speed]);

  return <div className="persona-head">
    <div ref={mount} className="persona-head-stage" aria-hidden="true" />
    {failed ? <p className="persona-head-status" role="status">Oops, I tripped on the way. 🙈 Refresh to try again.</p>
      : loading ? <Loader lines={COMING_LINES} />
        : voicing ? <Loader lines={SPEAKING_LINES} />
          : notice && <p className="persona-head-status" role="status">{notice}</p>}
  </div>;
});

export default PersonaHead;
