'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { demoApi } from '../demo/api.mjs';
import { X, Search, AlertCircle, CheckCircle2, LoaderCircle, PackageOpen } from 'lucide-react';
export const bdt = (n) =>
  '৳' +
  (Number(n || 0) / 100).toLocaleString('en-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const qty = (n) => Number(n || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 });
export const date = (n) =>
  n
    ? new Date(n.replace(' ', 'T') + (n.includes('Z') ? '' : 'Z')).toLocaleString('en-GB', {
        timeZone: 'Asia/Dhaka',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
export const moneyInput = (n) => (Number(n || 0) / 100).toFixed(2);
export const today = () => new Date(Date.now() + 21600000).toISOString().slice(0, 10);
let apiBranch;
export const setApiBranch = (id) => {
  apiBranch = id;
};
export async function api(path, options = {}) {
  try {
    return await demoApi(path, options, apiBranch);
  } catch (error) {
    if (error.status === 401 && path !== '/login' && path !== '/me')
      window.dispatchEvent(new Event('session-expired'));
    throw error;
  }
}
export function useData(path) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [loadedPath, setLoadedPath] = useState(null),
    [version, bump] = useState(0);
  const reload = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api(path)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) {
          setData(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoadedPath(path);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [path, version]);
  const current = loadedPath === path;
  return {
    data: current ? data : null,
    error: current ? error : '',
    loading: loading || !current,
    reload,
  };
}
export function usePagedData(path) {
  const [selection, setSelection] = useState({ path, page: 1 });
  const page = selection.path === path ? selection.page : 1;
  const state = useData(path + (path.includes('?') ? '&' : '?') + 'page=' + page);
  return {
    ...state,
    data: state.data?.items,
    hasMore: state.data?.has_more,
    page,
    setPage: (nextPage) => setSelection({ path, page: nextPage }),
  };
}
export function Pagination({ state }) {
  const { page, hasMore, loading, setPage } = state;
  if (page === 1 && !hasMore) return null;
  return (
    <nav className="form-footer" aria-label="Pagination">
      <Button
        variant="secondary"
        disabled={loading || page === 1}
        onClick={() => setPage(page - 1)}
      >
        Previous
      </Button>
      <span>Page {page}</span>
      <Button variant="secondary" disabled={loading || !hasMore} onClick={() => setPage(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
export function Button({ children, variant = 'primary', className = '', ...props }) {
  return (
    <button className={'btn ' + variant + ' ' + className} {...props}>
      {children}
    </button>
  );
}
export function Field({ label, children, hint, wide = false }) {
  return (
    <label className={'field ' + (wide ? 'wide' : '')}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Input({ value, onChange, ...props }) {
  return <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />;
}
export function Select({ value, onChange, options, placeholder, ...props }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) =>
        typeof o === 'string' ? (
          <option key={o} value={o}>
            {o}
          </option>
        ) : (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ),
      )}
    </select>
  );
}
export const opts = (data, display = 'name') =>
  (data || []).map((x) => ({ value: x.id, label: x[display] }));
export function SearchBox({ value, onChange, onKeyDown, placeholder = 'Search...' }) {
  return (
    <div className="search">
      <Search size={17} />
      <Input
        aria-label={placeholder}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
      />
    </div>
  );
}
export function Notice({ error, success }) {
  return error ? (
    <div className="notice error">
      <AlertCircle size={18} />
      {error}
    </div>
  ) : success ? (
    <div className="notice success">
      <CheckCircle2 size={18} />
      {success}
    </div>
  ) : null;
}
export function DataState({ state, children }) {
  if (state.loading && !state.data)
    return (
      <div className="loading">
        <LoaderCircle className="spin" /> Loading data…
      </div>
    );
  if (state.error) return <Notice error={state.error} />;
  return children;
}
export function Empty({ text = 'No records found' }) {
  return (
    <div className="empty">
      <PackageOpen size={32} />
      <strong>{text}</strong>
      <small>Records will appear here when available.</small>
    </div>
  );
}
export function Table({ columns, rows, keyField = 'id', empty = 'No records found' }) {
  return rows?.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.label}
                scope="col"
                className={[c.className, c.right && 'right'].filter(Boolean).join(' ')}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r[keyField] ?? i}>
              {columns.map((c) => (
                <td
                  key={c.label}
                  className={[c.className, c.right && 'right'].filter(Boolean).join(' ')}
                >
                  {c.render ? c.render(r) : (r[c.field] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty text={empty} />
  );
}
export function Badge({ children, tone = 'neutral' }) {
  return <span className={'badge ' + tone}>{children}</span>;
}
export function PageHeading({ title, description, actions }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}
export function Card({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={'card ' + className}>
      {(title || actions) && (
        <header className="card-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <div className="actions">{actions}</div>
        </header>
      )}
      {children}
    </section>
  );
}
export function Metric({ label, value, icon: Icon, tone = 'mint', sub }) {
  return (
    <section className="metric">
      <div className={'metric-icon ' + tone}>{Icon && <Icon size={20} />}</div>
      <div className="metric-label">{label}</div>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </section>
  );
}
const overlayStack = [];
let bodyOverflow;
const focusable = 'button,input,select,textarea,a[href],summary,[tabindex]';

export function useOverlayFocus(ref, enabled, onClose, backgroundSelector) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const panel = ref.current;
    if (!enabled || !panel) return;
    const previous = document.activeElement;
    const background = backgroundSelector ? document.querySelector(backgroundSelector) : null;
    const wasInert = background?.inert;
    if (background) background.inert = true;
    if (!overlayStack.length) bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    overlayStack.push(panel);
    panel.focus({ preventScroll: true });
    const handler = (event) => {
      if (overlayStack.at(-1) !== panel) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const entries = [...panel.querySelectorAll(focusable)].filter(
        (entry) =>
          entry.tabIndex >= 0 &&
          !entry.matches(':disabled') &&
          !entry.closest('[inert]') &&
          entry.getClientRects().length &&
          getComputedStyle(entry).visibility === 'visible',
      );
      const first = entries[0],
        last = entries.at(-1);
      const active = document.activeElement;
      if (
        !entries.length ||
        active === panel ||
        !panel.contains(active) ||
        (event.shiftKey ? active === first : active === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? (last ?? panel) : (first ?? panel)).focus();
      }
    };
    document.addEventListener('keydown', handler, true);
    return () => {
      document.removeEventListener('keydown', handler, true);
      const index = overlayStack.indexOf(panel);
      if (index !== -1) overlayStack.splice(index, 1);
      if (!overlayStack.length) document.body.style.overflow = bodyOverflow;
      if (background) background.inert = wasInert;
      if (previous?.isConnected && (!overlayStack.length || overlayStack.at(-1).contains(previous)))
        previous.focus({ preventScroll: true });
    };
  }, [ref, enabled, backgroundSelector]);
}

export function Modal({ title, subtitle, onClose, children, large = false }) {
  const panel = useRef(null);
  useOverlayFocus(panel, true, onClose, '.app-frame, .login-shell');
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={'modal ' + (large ? 'large' : '')}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" aria-label="Close dialog" onClick={onClose}>
            <X size={21} />
          </button>
        </header>
        <div className="modal-content">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
export function useAction(onSuccess) {
  const [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  const run = async (fn, message = 'Saved successfully') => {
    if (busy) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await fn();
      setSuccess(message);
      await onSuccess?.(data);
      return data;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { run, error, success, busy };
}
export function FormFooter({ busy, onClose, label = 'Save changes', disabled = false }) {
  return (
    <div className="form-footer">
      <Button variant="secondary" type="button" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" disabled={busy || disabled}>
        {busy ? 'Saving…' : label}
      </Button>
    </div>
  );
}
export function DateFilter({ from, to, setFrom, setTo }) {
  return (
    <div className="date-filter">
      <Field label="From">
        <Input type="date" value={from} onChange={setFrom} />
      </Field>
      <Field label="To">
        <Input type="date" value={to} onChange={setTo} />
      </Field>
    </div>
  );
}
export function useDates(initialFrom = today().slice(0, 7) + '-01') {
  const [from, setFrom] = useState(initialFrom),
    [to, setTo] = useState(today());
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  return { from, to, setFrom, setTo, query: '?' + query };
}
export const methods = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK', label: 'Bank transfer' },
  { value: 'MOBILE', label: 'Mobile wallet' },
];

export const tenderMethods = [
  ...methods,
  { value: 'CARD', label: 'Card' },
  { value: 'BKASH', label: 'bKash' },
];

export const saleTenderMethods = tenderMethods.filter(({ value }) =>
  ['CASH', 'CARD', 'BKASH'].includes(value),
);
