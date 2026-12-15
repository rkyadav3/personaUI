import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useOp } from '../../lib/hooks.js';
import { Notice } from '../Loading.jsx';
import Popover from '../Popover.jsx';

/** Paid checkout on/off, payment status and how refunds work, in one small dropdown next to Store's actions. */
export default function StoreCheckoutMenu({ disabled }) {
  return <Popover label="Checkout & refunds" icon="box" ariaLabel="Checkout and refunds" align="end" disabled={disabled}><CheckoutPanel /></Popover>;
}

function CheckoutPanel() {
  const { data, error, reload } = useOp('payments.settings');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  if (!data) return error ? <Notice kind="error">{error}</Notice> : <p role="status">Checking checkout…</p>;
  async function toggle(enabled) {
    setBusy(true); setMsg(null);
    try { await api('payments.saveSettings', { enabled }); await reload(); setMsg({ kind: 'success', t: enabled ? 'Paid checkout is on.' : 'Paid checkout is off. Free items can still be claimed.' }); }
    catch (failure) { setMsg({ kind: 'error', t: failure.message }); }
    finally { setBusy(false); }
  }
  return <div className="store-checkout-panel">
    <h3>Paid checkout</h3>
    <p>{data.configured ? `Payments go through the shared Razorpay account${data.testMode ? ' (test mode)' : ''}.` : 'Paid checkout is not set up on this site yet. Contact Support to enable it.'}</p>
    <label className="toggle"><input type="checkbox" checked={!!data.enabled} disabled={busy || !data.configured} onChange={event => toggle(event.target.checked)} />{busy ? 'Saving…' : 'Sell paid items on my profile'}</label>
    <Notice kind={msg?.kind}>{msg?.t}</Notice>
    <h3>Refunds</h3>
    <p>{data.webhookConfigured ? 'Refunds made through the payment provider update orders here automatically, and buyers see them on their receipts.' : 'Automatic refund updates are not set up yet, so refunded orders may not change here.'} To request a refund for a buyer, contact Support with the receipt number.</p>
    <div className="row"><Link className="btn small" to="/admin/purchases">Orders</Link><Link className="btn small" to="/admin/support">Support</Link></div>
  </div>;
}
