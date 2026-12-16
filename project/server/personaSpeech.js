// Spoken answers for the persona's talking head: Gemini TTS on the server, so visitors never download a voice
// model. Served as POST /api/chat?channel=speech (no extra Vercel function).
//
// Cost and abuse control:
//  - Visitors can only voice an answer the persona actually gave: /api/chat signs each reply with a short-lived
//    HMAC token (speechToken) and this endpoint re-checks it against the exact text.
//  - Voice and speaking style come from the owner's SAVED page settings, and nothing is spoken unless the owner
//    switched the 3D head on. Only the signed-in owner may preview unsaved voice settings or arbitrary text.
//  - A per-instance rate limit on top (add Vercel firewall rate limiting for real protection).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { normalizePage } from '../shared/pageSettings.js';
import { DEFAULT_HEAD_VOICE, HEAD_SPEED, HEAD_VOICES, cleanSpeechStyle, speakableText, speechStyle } from '../shared/speech.js';
import { HttpError } from './http.js';

const VERSION = 'persona-speech-v1';
const TOKEN_SECONDS = 15 * 60;
const INTERACTIONS = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export const normalizeSlug = (slug, fallback = process.env.DEFAULT_SLUG) => String(slug || fallback || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
const replyText = text => String(text ?? '').trim().slice(0, 10000);   // same as the browser keeps (lib/personaChat.js)
const signature = (secret, slug, text, exp) => createHmac('sha256', secret)
  .update(JSON.stringify([VERSION, slug, createHash('sha256').update(replyText(text)).digest('base64url'), exp])).digest('base64url');

/** Token for one persona reply: lets the visitor's browser ask for that exact text to be spoken, for 15 minutes. */
export function speechToken(slug, text, { secret = process.env.SESSION_SECRET, now = Date.now() } = {}) {
  if (!secret || !replyText(text)) return null;
  const exp = Math.floor(now / 1000) + TOKEN_SECONDS;
  return `${exp}.${signature(secret, normalizeSlug(slug), text, exp)}`;
}

export function verifySpeechToken(token, slug, text, { secret = process.env.SESSION_SECRET, now = Date.now() } = {}) {
  const [expText, supplied, extra] = String(token || '').split('.');
  const exp = Number(expText);
  if (!secret || extra !== undefined || !Number.isSafeInteger(exp) || !supplied || exp < Math.floor(now / 1000)) return false;
  const expected = Buffer.from(signature(secret, normalizeSlug(slug), text, exp));
  const given = Buffer.from(supplied);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Adds a speech token to a successful chat reply body. */
export function withSpeech(body, slug, options) {
  if (!body || typeof body.reply !== 'string' || !body.reply.trim()) return body;
  const speech = speechToken(slug, body.reply, options);
  return speech ? { ...body, speech } : body;
}

/** A WAV header for headerless 16-bit mono PCM (in case the API returns raw L16). */
export function wavFromPcm(pcm, sampleRate = 24000) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Finds the base64 audio in an Interactions API response (steps[].content[] with type "audio"). */
export function audioFromResponse(json) {
  const found = [];
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'audio' && typeof node.data === 'string') found.push(node);
    for (const value of Object.values(node)) if (value && typeof value === 'object') visit(value);
  };
  const outputs = Array.isArray(json?.steps) ? json.steps.filter(step => step?.type === 'model_output') : [];
  visit(outputs.length ? outputs : json);
  const last = found.at(-1);
  if (!last) return null;
  const bytes = Buffer.from(last.data, 'base64');
  if (!bytes.length) return null;
  return bytes.subarray(0, 4).toString('ascii') === 'RIFF' ? bytes : wavFromPcm(bytes, Number(last.sample_rate || last.sampleRate) || 24000);
}

// Google's current speech models: https://ai.google.dev/gemini-api/docs/speech-generation (set GEMINI_TTS_MODEL to change).
export const DEFAULT_TTS_MODEL = 'gemini-3.1-flash-tts-preview';

/** A message that says what actually went wrong; Vercel's function log keeps Google's full answer. */
export function speechFailure(status, model, detail = '') {
  let reason = '';
  try { reason = String(JSON.parse(detail)?.error?.message || '').slice(0, 160); } catch { /* not JSON */ }
  const why = reason ? ` (Google: ${reason})` : '';
  if (status === 429) return `The voice has used up its Google quota for now. Try again in a minute; if it keeps happening, the site owner needs a higher Gemini API limit or billing.${why} The answer is in the chat.`;
  if (status === 401 || status === 403) return `Google refused the site's Gemini API key for speech${why}. The site owner should check GEMINI_API_KEY in Vercel. The answer is in the chat.`;
  if (status === 400 || status === 404) return `Google did not accept the voice request for model "${model}"${why}. The site owner should check GEMINI_TTS_MODEL and the chosen voice. The answer is in the chat.`;
  return `Google's voice service is having trouble right now (error ${status}). Try again in a minute. The answer is in the chat.`;
}

export async function geminiSpeech({ text, voice, style }, { fetcher = fetch, key = process.env.GEMINI_API_KEY, model = process.env.GEMINI_TTS_MODEL || DEFAULT_TTS_MODEL } = {}) {
  if (!key) throw new HttpError(503, 'The voice is not set up on this site yet.');
  const part = { type: 'text', text };
  if (style) part.annotations = [{ type: 'speech_metadata', style }];
  const body = JSON.stringify({ model, input: [{ type: 'user_input', content: [part] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] } });
  const send = () => fetcher(INTERACTIONS, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(45000), body });
  let response = await send();
  // Google documents occasional 500s from its speech models (text came back instead of audio): one retry.
  if (response.status >= 500) response = await send();
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    console.error('persona-speech', response.status, model, detail);
    throw new HttpError(response.status === 429 ? 429 : 502, speechFailure(response.status, model, detail));
  }
  const audio = audioFromResponse(await response.json());
  if (!audio) throw new HttpError(502, 'The voice returned no audio. The answer is in the chat.');
  return audio;
}

const recent = new Map();
const limited = (ip, perMinute = 10) => {
  const now = Date.now(), hits = (recent.get(ip) || []).filter(t => now - t < 60000);
  hits.push(now); recent.set(ip, hits); if (recent.size > 5000) recent.clear();
  return hits.length > perMinute;
};

/**
 * POST { slug, text, token }               -> audio/wav of that persona reply (visitors)
 * POST { slug, text, voice, style, speed }  -> audio/wav preview with unsaved settings (signed-in owner only)
 */
export function createSpeechHandler({ viewerFor, findOwner, readPage, synthesize = geminiSpeech, secret = () => process.env.SESSION_SECRET, isLimited = limited }) {
  return async function speechHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'anon';
    if (isLimited(ip)) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'Too many spoken answers. Try again in a minute.' }); }
    try {
      const slug = normalizeSlug(req.body?.slug);
      const raw = typeof req.body?.text === 'string' ? req.body.text : '';
      const text = speakableText(raw);
      if (!slug || !text) throw new HttpError(400, 'Nothing to say.');
      const viewer = await viewerFor(req);
      const identity = await findOwner(slug, viewer);
      if (!identity?.id) throw new HttpError(404, 'This persona was not found.');
      const head = normalizePage(await readPage(identity.id)).head;
      const owner = Boolean(viewer?.id && viewer.id === identity.id);
      let voice = head.voice, style = head.style, speed = head.speed;
      if (owner) {
        if (HEAD_VOICES[req.body?.voice]) voice = req.body.voice;
        if (typeof req.body?.style === 'string') style = cleanSpeechStyle(req.body.style);
        const asked = Number(req.body?.speed);
        if (Number.isFinite(asked)) speed = Math.min(HEAD_SPEED.max, Math.max(HEAD_SPEED.min, asked));
      } else {
        if (!head.show || !head.url) throw new HttpError(403, 'The voice is switched off for this persona.');
        if (!verifySpeechToken(req.body?.token, slug, raw, { secret: secret() })) throw new HttpError(403, 'This answer can no longer be spoken. Ask again to hear it.');
      }
      const audio = await synthesize({ text, voice: HEAD_VOICES[voice] ? voice : DEFAULT_HEAD_VOICE, style: speechStyle(style, speed) });
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(audio.length));
      return res.status(200).send(audio);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('persona-speech', error?.name, error?.message?.slice?.(0, 200));
      return res.status(error instanceof HttpError ? error.status : 502).json({ error: error instanceof HttpError ? error.message : 'The voice is unavailable right now. The answer is in the chat.' });
    }
  };
}
