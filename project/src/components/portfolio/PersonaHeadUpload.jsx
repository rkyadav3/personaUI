import { useId, useState } from 'react';
import JSZip from 'jszip';
import { useAuth } from '../../lib/auth.jsx';
import { uploadAsset } from '../MediaUpload.jsx';
import { ASSET_MAX_BYTES } from '../../../shared/assets.js';
import { playSpeech, primeAudio } from '../PersonaHead.jsx';

const REQUIRED = ['skin.glb', 'offset.ply', 'animation.glb'];

/** Checks that a .zip is a LAM talking-head package: one folder holding skin.glb, offset.ply and animation.glb. */
export async function checkHeadZip(file) {
  if (!/\.zip$/i.test(file.name)) throw new Error('Choose the .zip file made for your 3D head.');
  if (file.size > ASSET_MAX_BYTES) throw new Error('The head file must be 50 MB or smaller.');
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error('This file is not a readable ZIP archive.'); }
  const names = Object.keys(zip.files).filter(name => !name.startsWith('__MACOSX/'));
  const folders = names.filter(name => zip.files[name].dir);
  const folder = folders.find(dir => REQUIRED.every(part => names.includes(dir + part)));
  if (!folder) {
    const missing = REQUIRED.filter(part => !names.some(name => name.endsWith(`/${part}`) || name === part));
    throw new Error(missing.length
      ? `This is not a 3D head package: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing.`
      : 'Put skin.glb, offset.ply and animation.glb together inside one folder in the ZIP.');
  }
  return folder.slice(0, -1);
}

export default function PersonaHeadUpload({ value, onChange }) {
  const id = useId(), { user } = useAuth() || {};
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [name, setName] = useState('');

  async function choose(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setBusy(true); setError('');
    try {
      if (!user?.id) throw new Error('Sign in before uploading a file.');
      await checkHeadZip(file);
      const asset = await uploadAsset(file, 'media');
      onChange(`/api/media?owner=${encodeURIComponent(user.id)}&id=${asset.id}`);
      setName(asset.name);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <div className="f media-field">
    <label htmlFor={`${id}-file`}>3D head file (.zip)</label>
    <div className="media-upload-row">
      <input id={`${id}-file`} type="file" accept=".zip,application/zip" disabled={busy} onChange={choose} />
      {value && <button type="button" className="btn small" disabled={busy} onClick={() => { onChange(''); setName(''); }}>Remove head</button>}
    </div>
    <small className="hint" role="status">{busy ? 'Checking and uploading…' : name ? `${name} uploaded` : value ? 'A 3D head is attached.' : 'ZIP up to 50 MB with skin.glb, offset.ply and animation.glb.'}</small>
    {error && <small className="notice error" role="alert">{error}</small>}
  </div>;
}

/** Plays a sample line with the chosen (unsaved) voice. Only the signed-in owner may preview settings. */
export function HeadVoiceTest({ voice, style, speed }) {
  const { user } = useAuth() || {};
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function test() {
    primeAudio(); setBusy(true); setError('');
    try { await playSpeech({ slug: user?.slug, text: 'Hi! This is how I will sound when I answer your visitors.', voice, style, speed }); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <div className="f">
    <button type="button" className="btn small" disabled={busy || !user?.slug} onClick={test}>{busy ? 'Clearing my throat…' : 'Test voice'}</button>
    {error && <small className="notice error" role="alert">{error}</small>}
  </div>;
}
