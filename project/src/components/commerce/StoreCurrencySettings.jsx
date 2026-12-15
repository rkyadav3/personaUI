import { useState } from 'react';
import { CHECKOUT_CURRENCIES } from '../../../shared/commerce.js';
import { Field, Notice } from '../Ui.jsx';
import { api } from '../../lib/api.js';
import Popover from '../Popover.jsx';

export default function StoreCurrencySettings({ data, onSaved, disabled }) {
  const [currency, setCurrency] = useState(data.currency || 'INR'), [applyToItems, setApply] = useState(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(null);
  const changed = data.items.filter(item => (item.currency || data.currency) !== currency).length;
  async function save(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setNotice(null);
    try {
      await api('items.currency', { currency, applyToItems, expectedVersion: data.version });
      setNotice({ kind: 'success', text: applyToItems ? `Store items now use ${currency}. Existing receipts keep their original currency.` : `New items will use ${currency}. Existing item currencies are unchanged.` });
      setApply(false); onSaved();
    } catch (error) { setNotice({ kind: 'error', text: error.message }); }
    finally { setBusy(false); }
  }
  return <Popover className="store-currency-settings" label={<>Currency · <b>{data.currency || 'INR'}</b></>} ariaLabel="Store currency" disabled={disabled} align="end" width="min(340px, calc(100vw - 32px))">
    <form onSubmit={save}><fieldset disabled={busy || disabled}>
      <Field label="Default Store currency"><select aria-label="Default Store currency" value={currency} onChange={event => setCurrency(event.target.value)}>{CHECKOUT_CURRENCIES.map(code => <option key={code}>{code}</option>)}</select></Field>
      <p>New items and the assistant use this currency. Existing items keep theirs.</p>
      <label className="toggle"><input type="checkbox" checked={applyToItems} onChange={event => setApply(event.target.checked)} />Also apply to existing items</label>
      {applyToItems && <p role="status">{changed} {changed === 1 ? 'item' : 'items'} will change to {currency}. Prices are not converted, and past purchases keep their currency.</p>}
      <button className="btn primary">{busy ? 'Saving…' : applyToItems ? `Apply ${currency} to items` : 'Save currency'}</button>
    </fieldset></form><Notice kind={notice?.kind}>{notice?.text}</Notice>
  </Popover>;
}
