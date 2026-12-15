// Files attached in the Studio assistant chat: read in the browser so the assistant can answer from them,
// and uploaded to Files only when the user confirms. The PDF and Word readers load on first use.
import { api } from './api.js';
import { uploadToSigned } from './storage.js';

const MB = 1048576;
const TEXT = /\.(txt|md|markdown|csv|tsv|json|xml|html|htm|tex|js|py|r|yaml|yml|log|bib)$/i;
export const MAX_READ_BYTES = 25 * MB, MAX_TEXT = 40000;

async function textOf(file) {
  const name = file.name || '';
  if (TEXT.test(name) || /^text\//.test(file.type || '')) {
    const text = await file.text();
    return /\.html?$/i.test(name) ? text.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/gi, ' ') : text;
  }
  if (/\.pdf$/i.test(name) || file.type === 'application/pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    return (await extractText(pdf, { mergePages: true })).text;
  }
  if (/\.docx$/i.test(name)) {
    const module = await import('mammoth'), mammoth = module.default || module;
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  return null;
}

/** Returns { text, truncated, note }. An empty text means the assistant cannot read the file. */
export async function readAttachment(file) {
  if (file.size > MAX_READ_BYTES) return { text: '', note: 'This file is too large to read in chat (over 25 MB). You can still save it to Files.' };
  const raw = await textOf(file);
  if (raw === null) return { text: '', note: 'The assistant can read PDF, Word (.docx) and text files. You can still save this file.' };
  const text = String(raw).replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) return { text: '', note: 'No readable text was found in this file. Scanned PDFs and images cannot be read yet.' };
  return { text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT, ...(text.length > MAX_TEXT ? { note: `Only the first ${MAX_TEXT.toLocaleString()} characters are read.` } : {}) };
}

/** Same steps as Files → Upload: signed upload, register, then index when published to AI knowledge. */
export async function saveAttachments(files, { publish, call = api } = {}) {
  const signed = await call('files.signUploads', { names: files.map(file => file.name) });
  const ids = [];
  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    await uploadToSigned(signed[index].path, signed[index].token, file, 'files');
    const row = await call('files.register', { path: signed[index].path, name: file.name, folderId: null, folderParts: [], topicId: null, status: publish ? 'published' : 'draft', size: file.size });
    if (row?.id) ids.push(row.id);
  }
  let waiting = 0;
  if (publish && ids.length) {
    await call('index.sources', { kind: 'file', ids });
    try { waiting = (await call('index.embed', { seconds: 40 }))?.remaining || 0; } catch { waiting = ids.length; }
  }
  window.dispatchEvent(new Event('studio-changed'));
  return { saved: ids.length, ids, waiting };
}
