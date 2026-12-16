// Shared by the Chat page and the speech endpoint, so both agree on exactly what is spoken.

// Gemini TTS prebuilt voices offered for the persona's talking head (name -> character).
export const HEAD_VOICES = {
  Charon: 'Informative', Puck: 'Upbeat', Achird: 'Friendly', Sadaltager: 'Knowledgeable', Iapetus: 'Clear',
  Algenib: 'Gravelly', Orus: 'Firm', Zubenelgenubi: 'Casual', Kore: 'Firm', Sulafat: 'Warm', Aoede: 'Breezy',
  Leda: 'Youthful', Achernar: 'Soft', Vindemiatrix: 'Gentle', Zephyr: 'Bright', Despina: 'Smooth',
};
export const DEFAULT_HEAD_VOICE = 'Charon';
export const SPEECH_MAX_CHARS = 700;

/** Plain speakable text: no markdown, links or citation markers; at most ~700 characters, ending on a sentence. */
export function speakableText(text) {
  let clean = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[(\d+)\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[*_#>`~|]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:।])/g, '$1')
    .trim();
  if (clean.length > SPEECH_MAX_CHARS) {
    const cut = clean.slice(0, SPEECH_MAX_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('। '));
    clean = end > 200 ? cut.slice(0, end + 1) : `${cut}…`;
  }
  return clean;
}

export const HEAD_SPEED = { min: 0.75, max: 1.25, step: 0.05 };
/** Gemini TTS has no numeric speed: the pace is asked for in words, added to the speaking style. */
export function paceHint(speed) {
  const s = Number(speed) || 1;
  if (s <= 0.82) return 'speak slowly, with relaxed pauses';
  if (s <= 0.93) return 'speak a little slower than usual';
  if (s >= 1.18) return 'speak quickly and briskly';
  if (s >= 1.07) return 'speak a little faster than usual';
  return '';
}
export const speechStyle = (style, speed) => [style, paceHint(speed)].filter(Boolean).join('; ').slice(0, 140);

/** One speaking-style hint for the voice, e.g. "warm and friendly". */
export const cleanSpeechStyle = value => String(typeof value === 'string' ? value : '').replace(/[\u0000-\u001f<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
