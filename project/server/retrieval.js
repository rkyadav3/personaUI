// Shared retrieval helpers for the public persona chat and the admin "Test a question" box.
// They only shape queries and choose among passages that knowledgeBoundary has already approved.
import { publishedPassages } from './knowledgeBoundary.js';
import { run } from './supabase.js';

const STOP = new Set('a an and are as at be by for from has have in is it its of on or that the this to was were will with i my me you your do does did what how why who which when where can could would should tell about please there their them they he she his her us our we am been being than then so if into any some more also just'.split(' '));
const FOLLOW_UP = /\b(it|its|that|this|those|these|they|them|their|he|she|his|her|there|more|else|another|other|same|above|previous|earlier|again|elaborate|expand|example|examples)\b/i;
const GREETING = /^(hi|hii+|hello|hey|hiya|yo|namaste|good (morning|afternoon|evening)|thanks|thank you|thx|ok(ay)?|cool|great|bye|goodbye)[\s!.,?🙂😊👋]*$/i;

export const CHAT_HISTORY_LIMIT = 6;
export const MAX_PASSAGES = 6;
const CONTEXT_CHARS = 7000;

const terms = text => (String(text || '').toLowerCase().match(/[a-z0-9]+/g) || []).filter(word => word.length > 1 && !STOP.has(word));

/** Postgres to_tsquery text. Tokens are [a-z0-9] only, so they are safe to join; longer words also match by prefix. */
export const keywordQuery = text => [...new Set(terms(text))].slice(0, 24).map(word => word.length >= 4 ? `${word}:*` : word).join(' | ');

export const isGreeting = text => GREETING.test(String(text || '').trim());

/** Keep only well-formed {role,text} turns, newest last. Earlier replies help resolve "it"/"that"; they are never sources. */
export function cleanHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.text === 'string' && item.text.trim())
    .slice(-CHAT_HISTORY_LIMIT).map(item => ({ role: item.role, text: item.text.trim().slice(0, 600) }));
}

/** A short or pronoun-led question ("what about pricing?", "tell me more about it") borrows the last visitor question for search. */
export function retrievalQuery(question, history = []) {
  const previous = [...history].reverse().find(item => item.role === 'user' && item.text !== question)?.text;
  if (!previous) return question;
  const followUp = terms(question).length < 4 || FOLLOW_UP.test(question);
  return followUp ? `${previous}\n${question}` : question;
}

const wordSet = text => new Set(terms(text));
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let same = 0; for (const word of a) if (b.has(word)) same++;
  return same / Math.min(a.size, b.size);
}

/** Re-order approved candidates for the question. The database fuses vector and keyword ranks, which loses how
 *  close each match really was; this puts back the strongest meaning matches, rewards passages whose document
 *  title or section names the visitor's words, and drops weak tail matches that only add noise to the prompt.
 *  Pure and deterministic, so the website chat and the admin "Test a question" box rank the same way. */
export function rankPassages(rows, query, { gap = 0.12 } = {}) {
  const list = (rows || []).filter(row => row && typeof row.content === 'string' && row.content.trim());
  if (!list.length) return [];
  const wanted = wordSet(query);
  const top = Math.max(...list.map(row => Number(row.similarity) || 0));
  const scored = list.map((row, order) => {
    const similarity = Number(row.similarity) || 0, keyword = Math.min(1, Number(row.keyword_rank) || 0);
    const label = wordSet(`${row.source_name || ''} ${row.heading || ''}`);
    let labelHits = 0; for (const word of wanted) if (label.has(word)) labelHits++;
    const body = wordSet(row.content);
    let bodyHits = 0; for (const word of wanted) if (body.has(word)) bodyHits++;
    const coverage = wanted.size ? bodyHits / wanted.size : 0;
    const score = similarity + 0.25 * keyword + 0.04 * Math.min(3, labelHits) + 0.08 * coverage - order * 0.002;
    return { row, score, similarity, keyword, labelHits, coverage };
  });
  // Keep a passage when its meaning is close to the best match, or when it clearly contains the asked-for words.
  const kept = scored.filter(item => top <= 0 || item.similarity >= top - gap || item.keyword > 0 || item.labelHits > 0 || item.coverage >= 0.5);
  return kept.sort((a, b) => b.score - a.score).map(item => item.row);
}

/** Pick diverse, non-repeating passages: at most two per source, near-duplicates dropped, within a context budget. */
export function selectPassages(rows, { max = MAX_PASSAGES, perSource = 2, budget = CONTEXT_CHARS } = {}) {
  const chosen = [], used = new Map(), seen = [];
  let chars = 0;
  for (const row of rows || []) {
    if ((used.get(row.source_name) || 0) >= perSource) continue;
    const words = wordSet(row.content);
    if (seen.some(other => overlap(words, other) > 0.8)) continue;
    if (chosen.length && chars + row.content.length > budget) continue;
    chosen.push(row); seen.push(words); chars += row.content.length;
    used.set(row.source_name, (used.get(row.source_name) || 0) + 1);
    if (chosen.length >= max) break;
  }
  return chosen;
}

/** Join two chunks, dropping the words the chunker repeated at the start of the next one. */
export function stitch(first, second) {
  const a = first.split(/\s+/), b = second.split(/\s+/);
  for (let size = Math.min(40, a.length, b.length); size >= 5; size--)
    if (a.slice(-size).join(' ') === b.slice(0, size).join(' ')) return `${first} ${b.slice(size).join(' ')}`.trim();
  return `${first}\n${second}`;
}

/** Give the strongest passages the text just before and after them, so answers are not cut mid-thought.
 *  Neighbours are re-approved through publishedPassages before use. Never throws: retrieval still works without it. */
export async function expandNeighbours(db, passages, { top = 2, budget = CONTEXT_CHARS } = {}) {
  try {
    const targets = passages.slice(0, top);
    if (!targets.length) return passages;
    const positions = await run(db.from('chunks').select('id,source_key,ord').in('id', targets.map(row => row.id)));
    const keys = [...new Set(positions.map(row => row.source_key))];
    if (!keys.length) return passages;
    const wanted = new Set(positions.flatMap(row => [`${row.source_key}#${row.ord - 1}`, `${row.source_key}#${row.ord + 1}`]));
    const ords = [...new Set(positions.flatMap(row => [row.ord - 1, row.ord + 1]))].filter(ord => ord >= 0);
    const near = (await run(db.from('chunks').select('id,source_key,ord').in('source_key', keys).in('ord', ords)))
      .filter(row => wanted.has(`${row.source_key}#${row.ord}`));
    const approved = new Map((await publishedPassages(db, near.map(row => ({ id: row.id, similarity: 0 })))).map(row => [String(row.id), row.content]));
    const where = new Map([...positions, ...near].map(row => [String(row.id), row]));
    const taken = new Set(passages.map(row => String(row.id)));
    let chars = passages.reduce((sum, row) => sum + row.content.length, 0);
    return passages.map((row, index) => {
      const at = where.get(String(row.id));
      if (index >= top || !at) return row;
      const find = ord => near.find(item => item.source_key === at.source_key && item.ord === ord && approved.has(String(item.id)) && !taken.has(String(item.id)));
      let content = row.content;
      for (const [item, before] of [[find(at.ord - 1), true], [find(at.ord + 1), false]]) {
        if (!item) continue;
        const text = approved.get(String(item.id));
        if (chars + text.length > budget * 1.4) continue;
        content = before ? stitch(text, content) : stitch(content, text);
        chars += text.length; taken.add(String(item.id));
      }
      return content === row.content ? row : { ...row, content };
    });
  } catch (error) {
    console.error('neighbour expansion skipped', error?.message || error);
    return passages;
  }
}

/** The full retrieval step shared by the website chat and the admin test box: rank, pick diverse passages,
 *  then give the best ones their surrounding text. `rows` must already be approved by publishedPassages. */
export const buildPassages = (db, rows, query) => expandNeighbours(db, selectPassages(rankPassages(rows, query)));

/** Remove citation markers that point at passages the model was never given, such as [7] when there were 4. */
export function cleanCitations(reply, count) {
  return String(reply || '').replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (match, list) => {
    const valid = list.split(/\s*,\s*/).map(Number).filter(n => n >= 1 && n <= count);
    return valid.length ? valid.map(n => `[${n}]`).join('') : '';
  }).replace(/[ \t]+([.,;:!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').trim();
}

/** Sources the answer actually cites, in citation order. Falls back to every passage when the model cited none. */
export function citedSources(reply, passages) {
  const cited = [...String(reply || '').matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]) - 1).filter(index => index >= 0 && index < passages.length);
  const pick = cited.length ? cited.map(index => passages[index]) : passages;
  return [...new Set(pick.map(row => row.source_name).filter(Boolean))];
}

/** Each passage is labelled with its document and section path so the model can tell apart, say, the
 *  "Pricing" section of two different services, and prefer the passage that matches the question best. */
export const passageContext = passages => passages
  .map((row, index) => `[${index + 1}] (${row.source_name}${row.heading ? ` > ${row.heading}` : ''})\n${row.content}`).join('\n\n');

export const historyContext = history => history.length
  ? `Conversation so far (only to understand what the visitor is referring to; not a source of facts):\n${history.map(item => `${item.role === 'user' ? 'Visitor' : 'Me'}: ${item.text}`).join('\n')}\n\n`
  : '';
