import { useEffect, useId, useRef, useState } from 'react';
import Icon from './portfolio/Icon.jsx';
import '../styles/popover.css';

/**
 * Small anchored dropdown for compact settings and menus. It opens under its button, closes on an outside
 * click, Escape, or when the content calls close(), and never covers the page the way a dialog does.
 * children may be a node or a function ({ close }) => node.
 */
export default function Popover({ label, icon, children, align = 'start', className = '', buttonClass = 'btn', title, ariaLabel, width, disabled = false, caret = true, open: controlledOpen, onOpenChange }) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = next => { if (controlledOpen === undefined) setLocalOpen(next); onOpenChange?.(next); };
  const ref = useRef(null), panelId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  useEffect(() => { if (open) ref.current?.querySelector('.ui-popover-panel input:not([type="hidden"]):not(:disabled), .ui-popover-panel select:not(:disabled), .ui-popover-panel button:not(:disabled)')?.focus(); }, [open]);
  const close = () => setOpen(false);
  return <span className={`ui-popover${open ? ' open' : ''} ${className}`.trim()} ref={ref}>
    <button type="button" className={buttonClass} disabled={disabled} title={title} aria-label={ariaLabel} aria-expanded={open} aria-controls={panelId} aria-haspopup="true" onClick={() => setOpen(!open)}>
      {icon && <Icon n={icon} size={17} />}{label}{caret && label && <Icon n="chevron" size={14} />}
    </button>
    {open && <div id={panelId} className={`ui-popover-panel align-${align}`} style={width ? { width } : undefined} role="group" aria-label={ariaLabel || (typeof label === 'string' ? label : undefined)}>
      {typeof children === 'function' ? children({ close }) : children}
    </div>}
  </span>;
}

/** A list of actions inside a Popover, one per row. */
export function PopoverMenu({ children }) { return <div className="ui-popover-menu" role="menu">{children}</div>; }
