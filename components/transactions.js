'use client';
import { useState, useRef, useEffect, useId } from 'react';
import BranchStock from './branch-stock';
import { PartyForm } from './parties';
import { printReceipt } from './receipt';
import { encodeBarcode, exactScanMatches } from './barcode';
import {
  calculateCheckout,
  checkoutCurrency,
  checkoutDecimal,
  checkoutQuantity,
} from './checkout-numbers.mjs';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  ReceiptText,
  Printer,
  Check,
  ShoppingBag,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import {
  api,
  useData,
  usePagedData,
  Pagination,
  DataState,
  PageHeading,
  Card,
  Table,
  Button,
  SearchBox,
  Select,
  Field,
  Input,
  Modal,
  FormFooter,
  Notice,
  useAction,
  opts,
  bdt,
  qty,
  moneyInput,
  Badge,
  DateFilter,
  useDates,
  tenderMethods,
  saleTenderMethods,
  date,
  Empty,
} from './ui';
export const invoiceReference = (d) =>
  (d.type === 'SALE' ? 'S' : 'P') + '-' + String(d.id).padStart(6, '0');
export const invoiceDue = (d) =>
  d.status === 'RETURNED' ? 0 : d.total - (d.returned_total ?? 0) - d.paid + (d.refunded ?? 0);
const phoneDigits = (value) =>
  (value ?? '')
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, '')
    .replace(/^880(?=1)/, '0');
const matchesProduct = (product, search, category) =>
  [product.name, product.sku, product.barcode, product.brand]
    .join(' ')
    .toLowerCase()
    .includes(search.toLowerCase()) &&
  (!category || product.category === category);

function CheckoutPartyLookup({
  supplier,
  value,
  querying,
  matches,
  onChange,
  onChoose,
  pendingMessage,
}) {
  const listId = useId();
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const highlightedOption = useRef(null);
  const visible = focused && querying;
  const expanded = visible && matches.length > 0;
  const activeMatch = expanded ? matches[highlight] : undefined;
  useEffect(() => {
    highlightedOption.current?.scrollIntoView({ block: 'nearest' });
  }, [activeMatch]);
  const select = (party) => {
    onChoose(party);
    setFocused(false);
    setHighlight(-1);
  };
  return (
    <div className="checkout-party-lookup">
      <Field label={supplier ? 'Find supplier' : 'Find customer by phone'}>
        <Input
          type={supplier ? 'search' : 'tel'}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={activeMatch ? listId + '-' + highlight : undefined}
          value={value}
          placeholder={supplier ? 'Search by name or phone' : 'Phone number'}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setHighlight(-1);
          }}
          onChange={(next) => {
            setFocused(true);
            setHighlight(-1);
            onChange(next);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && visible) {
              event.preventDefault();
              setFocused(false);
              setHighlight(-1);
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              if (!querying || !matches.length) return;
              event.preventDefault();
              setFocused(true);
              setHighlight((current) =>
                event.key === 'ArrowDown'
                  ? (current + 1) % matches.length
                  : current <= 0
                    ? matches.length - 1
                    : current - 1,
              );
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              const match = activeMatch ?? (expanded && matches.length === 1 ? matches[0] : null);
              if (match) select(match);
            }
          }}
        />
      </Field>
      {visible &&
        (expanded ? (
          <ul
            className="checkout-party-results"
            id={listId}
            role="listbox"
            aria-label={supplier ? 'Matching suppliers' : 'Matching customers'}
          >
            {matches.map((party, index) => (
              <li
                id={listId + '-' + index}
                role="option"
                aria-selected={index === highlight}
                ref={index === highlight ? highlightedOption : undefined}
                key={party.id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(party)}
              >
                <strong>{party.name}</strong>
                {(party.phone || (supplier && party.address)) && (
                  <small>{party.phone || party.address}</small>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="checkout-party-results" role="status">
            {pendingMessage || (supplier ? 'No matching suppliers' : 'No matching customers')}
          </div>
        ))}
    </div>
  );
}
export function Checkout({
  purchase = false,
  user,
  navigate,
  active,
  branchId = 1,
  cashierDiscountPct = 0,
}) {
  const draftKey =
    'scentdesk:drafts:' +
    user.id +
    ':' +
    (purchase ? 'purchase' : 'sale') +
    (branchId === 1 ? '' : ':' + branchId);
  const pendingKey = draftKey + ':pending';
  const [pending, setPending] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(pendingKey));
    } catch {
      return null;
    }
  });
  const [retryApproval, setRetryApproval] = useState(false);
  const rememberPending = (value) => {
    setPending(value);
    try {
      if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
      else sessionStorage.removeItem(pendingKey);
    } catch {}
  };
  const [drafts, setDrafts] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey)) ?? [];
    } catch {
      return [];
    }
  });
  const state = useData('/products'),
    partyState = useData('/parties'),
    [search, setSearch] = useState(''),
    [cart, setCart] = useState([]),
    [party, setParty] = useState(''),
    [partySearch, setPartySearch] = useState(''),
    [stockLookup, setStockLookup] = useState(null),
    [addingSupplier, setAddingSupplier] = useState(false),
    [method, setMethod] = useState('CASH'),
    [discount, setDiscount] = useState('0'),
    [discountUnit, setDiscountUnit] = useState('amount'),
    [approval, setApproval] = useState({ email: '', password: '' }),
    [paid, setPaid] = useState(''),
    [split, setSplit] = useState(false),
    [tenders, setTenders] = useState({}),
    [note, setNote] = useState(''),
    [receipt, setReceipt] = useState(null),
    [added, setAdded] = useState(''),
    [category, setCategory] = useState(''),
    [scans, setScans] = useState([]);
  const request = useRef(null);
  const scanner = useRef(null);
  const checkoutForm = useRef(null);
  const wasActive = useRef(active);
  const reloadProducts = state.reload;
  const reloadParties = partyState.reload;
  const all = state.data || [],
    products = all.filter(
      (p) => p.active && (purchase ? p.kind !== 'VARIANT' : p.kind !== 'PACKAGING'),
    );
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const filtered = products.filter((p) => matchesProduct(p, search, category));
  const parties = (partyState.data || []).filter(
    (p) => p.active && p.type === (purchase ? 'supplier' : 'customer'),
  );
  useEffect(() => {
    if (active && !wasActive.current) {
      reloadProducts();
      reloadParties();
    }
    wasActive.current = active;
  }, [active, reloadProducts, reloadParties]);
  const add = (p) => {
    if (pending) return;
    if (!purchase && p.available <= 0) {
      setAdded('Out of stock');
      return;
    }
    setCart((prev) => {
      const line = prev.find((l) => l.id === p.id);
      return line
        ? prev.map((l) =>
            l.id === p.id ? { ...l, qty: String((checkoutQuantity(l.qty) ?? 0) + 1) } : l,
          )
        : [
            ...prev,
            {
              ...p,
              qty: '1',
              unit_price: moneyInput(purchase ? p.avg_cost : p.price),
              purchase_unit: p.kind === 'ML' ? 'ML' : 'PCS',
            },
          ];
    });
    request.current = null;
    setAdded(p.name + ' added');
  };
  const update = (id, k, v) => {
    request.current = null;
    setCart((old) => old.map((l) => (l.id === id ? { ...l, [k]: v } : l)));
  };
  const remove = (id) => {
    request.current = null;
    setCart((old) => old.filter((l) => l.id !== id));
  };
  const checkoutMethods = purchase ? tenderMethods : saleTenderMethods;
  const percent = discountUnit === 'percent';
  const {
    lines: quoteLines,
    subtotal,
    discountCents,
    total,
    pay,
    due,
    overpaid,
    payments,
    error,
    percentText,
  } = calculateCheckout({
    cart,
    purchase,
    discount,
    percent,
    paid,
    split,
    tenders,
    methods: checkoutMethods,
  });
  const editDiscount = (unit, value) => {
    setDiscountUnit(unit);
    setDiscount(value);
    request.current = null;
  };
  const checkoutError =
    error ||
    (due > 0 && !party
      ? 'Select a ' + (purchase ? 'supplier' : 'customer') + ' for credit transactions.'
      : '');
  const needsApproval =
    !purchase &&
    user.role === 'cashier' &&
    Number.isSafeInteger(subtotal) &&
    Number.isSafeInteger(discountCents) &&
    BigInt(discountCents) * 100n > BigInt(subtotal) * BigInt(cashierDiscountPct);
  const partyQuery = partySearch.trim().normalize('NFKC').toLowerCase();
  const phone = phoneDigits(partyQuery);
  const querying = Boolean(purchase ? partyQuery : phone);
  const searchPhone = phone && (!purchase || /^[+()\s.0-9০-৯-]+$/.test(partyQuery));
  const selectedParty = parties.find((item) => String(item.id) === party);
  const lookupMatches = querying
    ? parties.filter(
        (item) =>
          (purchase && item.name.normalize('NFKC').toLowerCase().includes(partyQuery)) ||
          (searchPhone && phoneDigits(item.phone).includes(phone)),
      )
    : [];
  const partyOptions = querying
    ? selectedParty && !lookupMatches.includes(selectedParty)
      ? [selectedParty, ...lookupMatches]
      : lookupMatches
    : parties;
  const chooseParty = (id) => {
    setParty(String(id));
    if (purchase) setPartySearch('');
    request.current = null;
  };
  const action = useAction(async (result) => {
    rememberPending(null);
    setRetryApproval(false);
    setCart([]);
    setDiscount('0');
    setDiscountUnit('amount');
    setApproval({ email: '', password: '' });
    setPaid('');
    setSplit(false);
    setTenders({});
    setNote('');
    setParty('');
    setPartySearch('');
    setSearch('');
    request.current = null;
    state.reload();
    partyState.reload();
    try {
      setReceipt(await api('/documents/' + result.id));
    } catch (e) {
      setReceipt({
        id: result.id,
        type: purchase ? 'PURCHASE' : 'SALE',
        lines: [],
        unavailable: true,
      });
    }
  });
  useEffect(() => {
    if (
      active &&
      !document.querySelector('[aria-modal="true"]') &&
      window.matchMedia('(pointer: fine)').matches
    )
      scanner.current?.focus({ preventScroll: true });
  }, [active]);
  useEffect(() => {
    if (!active || receipt || addingSupplier) return;
    const handleShortcut = (event) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.key === 'F2') {
        event.preventDefault();
        scanner.current?.focus({ preventScroll: true });
      }
      if (event.key === 'F9' && !action.busy && cart.length) {
        event.preventDefault();
        checkoutForm.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [active, receipt, addingSupplier, action.busy, cart.length]);
  const replaceDrafts = (entries) => {
    setDrafts(entries);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(entries));
    } catch {}
  };
  const holdCart = () => {
    const draft = {
      id: crypto.randomUUID(),
      label: (partyState.data || []).find((p) => String(p.id) === party)?.name ?? cart[0].name,
      cart,
      party,
      method,
      discount,
      discountUnit,
      paid,
      split,
      tenders,
      note,
      request: request.current,
    };
    replaceDrafts([...drafts, draft]);
    setCart([]);
    setParty('');
    setPartySearch('');
    setMethod('CASH');
    setDiscount('0');
    setDiscountUnit('amount');
    setApproval({ email: '', password: '' });
    setPaid('');
    setSplit(false);
    setTenders({});
    setNote('');
    request.current = null;
  };
  useEffect(() => {
    const preserveCart = (event) => {
      if (action.busy || receipt) event.preventDefault();
      else if (cart.length) holdCart();
    };
    window.addEventListener('scentdesk:branch-switch', preserveCart);
    return () => window.removeEventListener('scentdesk:branch-switch', preserveCart);
  });

  const resumeCart = (draft) => {
    setCart(draft.cart);
    setParty(draft.party);
    setMethod(checkoutMethods.some(({ value }) => value === draft.method) ? draft.method : 'CASH');
    setDiscount(draft.discount ?? '0');
    setDiscountUnit(draft.discountUnit ?? 'amount');
    setPaid(draft.paid);
    setSplit(draft.split);
    setTenders(draft.tenders);
    setNote(draft.note);
    setApproval({ email: '', password: '' });
    request.current = draft.request;
    replaceDrafts(drafts.filter((entry) => entry.id !== draft.id));
  };
  const submit = (e) => {
    e.preventDefault();
    if (!cart.length || pending || checkoutError) return;
    action.run(
      async () => {
        if (!purchase) {
          const demanded = new Map();
          for (const [index, l] of cart.entries()) {
            const p = all.find((x) => x.id === l.id) || l;
            const q = quoteLines[index].quantity;
            const items =
              p.kind === 'VARIANT'
                ? [
                    [p.source_id, q * p.consume_ml],
                    ...(p.packaging_id ? [[p.packaging_id, q]] : []),
                  ]
                : [[p.id, q]];
            for (const [id, n] of items) demanded.set(id, (demanded.get(id) || 0) + n);
          }
          // Cashier catalog omits packaging stock. API rechecks all components under row locks.
          for (const [id, n] of demanded) {
            const p = all.find((x) => x.id === id);
            if (p && n > p.stock) throw new Error('Insufficient shared stock: ' + p.name);
          }
        }
        if (!request.current) request.current = crypto.randomUUID();
        const body = {
          request_id: request.current,
          party_id: party || null,
          ...(split ? { payments } : { method, paid: checkoutDecimal(pay) }),
          discount: checkoutDecimal(discountCents),
          expectedTotal: total,
          note,
          lines: cart.map((l, index) => ({
            product_id: l.id,
            qty: quoteLines[index].quantity,
            ...(purchase
              ? {
                  unit_price: checkoutDecimal(quoteLines[index].unitPrice),
                  unit: l.purchase_unit,
                  ...(l.batch_number
                    ? { batch: { number: l.batch_number, expiry: l.expiry_date || undefined } }
                    : {}),
                }
              : {}),
          })),
        };
        rememberPending({ body, needsApproval });
        try {
          return await api(purchase ? '/purchases' : '/sales', {
            method: 'POST',
            body: needsApproval ? { ...body, approval } : body,
          });
        } catch (error) {
          if (error.status >= 400 && error.status < 500 && error.status !== 401)
            rememberPending(null);
          if (
            error.status === 409 &&
            error.message === 'Order total no longer matches POS prices'
          ) {
            reloadProducts();
            throw new Error('Prices changed. Remove and re-add the items to review the new total.');
          }
          throw error;
        }
      },
      purchase ? 'Purchase recorded' : 'Sale completed',
    );
  };
  const retryInvoice = () =>
    action.run(
      async () => {
        const body = retryApproval ? { ...pending.body, approval } : pending.body;
        try {
          return await api(purchase ? '/purchases' : '/sales', { method: 'POST', body });
        } catch (error) {
          if (error.status === 403 && pending.needsApproval) setRetryApproval(true);
          else if ([400, 403, 404, 409].includes(error.status)) rememberPending(null);
          throw error;
        }
      },
      purchase ? 'Purchase recorded' : 'Sale completed',
    );
  useEffect(() => {
    if (state.loading || !state.data || !scans.length) return;
    for (const code of scans) {
      const exact = exactScanMatches(products, code);
      const matches = exact.length
        ? exact
        : products.filter((p) => matchesProduct(p, code, category));
      if (matches.length === 1) add(matches[0]);
      else {
        if (exact.length > 1)
          setAdded('Multiple products match this code. Select the item manually.');
        setSearch((current) => current || code);
      }
    }
    setScans([]);
  }, [state.loading, state.data, scans, products, category, add]);
  const scan = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = search.trim();
    if (!code) return;
    setScans((before) => [...before, code]);
    setSearch('');
  };
  const totals = (
    <div className="totals checkout-totals" aria-live="polite">
      <div>
        <span>Subtotal</span>
        <strong>{checkoutCurrency(subtotal)}</strong>
      </div>
      <div>
        <span>Discount</span>
        <span>
          {discountCents > 0 && '− '}
          {checkoutCurrency(discountCents)}
        </span>
      </div>
      <div className="grand-total">
        <span>Total payable</span>
        <strong>{checkoutCurrency(total)}</strong>
      </div>
      <div>
        <span>Payment total</span>
        <strong>{checkoutCurrency(pay)}</strong>
      </div>
      {overpaid > 0 ? (
        <div className="due-line checkout-overpaid">
          <span>Overpayment</span>
          <strong>{checkoutCurrency(overpaid)}</strong>
        </div>
      ) : (
        <div className={due > 0 ? 'due-line' : undefined}>
          <span>Outstanding due</span>
          <strong>{checkoutCurrency(due)}</strong>
        </div>
      )}
    </div>
  );
  return (
    <div className={purchase ? 'checkout-workspace purchase-workspace' : 'checkout-workspace'}>
      <PageHeading
        title={purchase ? 'New purchase' : 'Point of sale'}
        actions={
          <Button variant="secondary" onClick={() => navigate(purchase ? 'purchases' : 'sales')}>
            <ReceiptText size={16} /> {purchase ? 'Purchase history' : 'Sales history'}
          </Button>
        }
      />
      <div className="pos-layout">
        <Card title={purchase ? 'Receive products' : 'Product catalogue'} className="catalog-card">
          <div className="pos-search">
            <Search size={19} />
            <input
              aria-label="Search or scan barcode"
              ref={scanner}
              placeholder="Search products or scan a barcode"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={scan}
            />
            <kbd className="checkout-shortcut">F2</kbd>
          </div>
          {search.trim() && filtered.length === 1 && (
            <Button type="button" variant="secondary" onClick={() => setStockLookup(filtered[0])}>
              Stock by branch
            </Button>
          )}
          <span
            className={
              added === 'Out of stock' || added.startsWith('Multiple products')
                ? 'checkout-scan-warning'
                : 'checkout-visually-hidden'
            }
            role="status"
          >
            {added}
          </span>
          {categories.length > 0 && (
            <div className="chips">
              <button
                className={!category ? 'chip selected' : 'chip'}
                aria-pressed={!category}
                onClick={() => setCategory('')}
              >
                All products
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  className={category === c ? 'chip selected' : 'chip'}
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <DataState state={state}>
            {filtered.length ? (
              <div className="checkout-products">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="checkout-product"
                    disabled={(!purchase && p.available <= 0) || action.busy || Boolean(pending)}
                    onClick={() => add(p)}
                  >
                    <span className="checkout-product-name">
                      <strong>{p.name}</strong>
                      <small>
                        {p.sku} · {p.size_ml ? p.size_ml + ' ml' : p.kind}
                      </small>
                    </span>
                    <span className="checkout-product-stock">
                      {p.available > 0 || purchase
                        ? qty(p.available) + (p.kind === 'ML' ? ' ML' : ' PCS') + ' in stock'
                        : 'Out of stock'}
                    </span>
                    {purchase ? (
                      <span className="checkout-product-price purchase-prices">
                        <span>
                          Avg. cost <b>{bdt(p.avg_cost)}</b>
                        </span>
                        <span>
                          Selling price <b>{bdt(p.price)}</b>
                        </span>
                      </span>
                    ) : (
                      <strong className="checkout-product-price">{bdt(p.price)}</strong>
                    )}
                    <span className="checkout-product-add">
                      <Plus size={16} aria-hidden="true" />
                      <span className="checkout-visually-hidden">
                        {purchase ? 'Add to invoice' : 'Add to cart'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <Empty text="No matching products" />
            )}
          </DataState>
          {cart.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              className="checkout-cart-jump"
              onClick={() => {
                checkoutForm.current?.scrollIntoView({ block: 'start' });
                checkoutForm.current?.focus({ preventScroll: true });
              }}
            >
              <ShoppingCart size={16} aria-hidden="true" />{' '}
              {purchase ? 'View invoice' : 'View cart'} · {bdt(total)}
            </Button>
          )}
        </Card>
        <Card
          title={purchase ? 'Purchase invoice' : 'Current sale'}
          subtitle={
            cart.length > 0
              ? cart.length + (cart.length === 1 ? ' product line' : ' product lines')
              : undefined
          }
          className="checkout-card"
          actions={
            cart.length > 0 && (
              <button
                className="icon-btn"
                title="Clear cart"
                aria-label="Clear cart"
                onClick={() => {
                  if (cart.length && confirm('Clear this invoice?')) {
                    setCart([]);
                    setDiscount('0');
                    setPaid('');
                    setSplit(false);
                    setTenders({});
                    request.current = null;
                  }
                }}
              >
                <Trash2 size={17} />
              </button>
            )
          }
        >
          {cart.length > 0 && (
            <div className="toolbar checkout-toolbar">
              <Button
                type="button"
                variant="secondary"
                disabled={!cart.length || action.busy || drafts.length >= 12}
                onClick={holdCart}
              >
                Hold bill
              </Button>
            </div>
          )}
          {drafts.length > 0 && (
            <div className="toolbar">
              {drafts.map((draft) => (
                <Button
                  key={draft.id}
                  type="button"
                  variant="secondary"
                  disabled={cart.length > 0 || action.busy || Boolean(pending)}
                  onClick={() => resumeCart(draft)}
                >
                  Resume {draft.label} · {draft.cart.length}{' '}
                  {draft.cart.length === 1 ? 'item' : 'items'}
                </Button>
              ))}
            </div>
          )}
          {pending && (
            <div className="checkout-pending">
              <strong>Confirm your previous invoice</strong>
              <p>Retry the same request to check or complete it before starting another invoice.</p>
              {retryApproval && (
                <div className="form-grid">
                  <Field label="Manager email">
                    <Input
                      type="email"
                      value={approval.email}
                      onChange={(email) => setApproval((old) => ({ ...old, email }))}
                    />
                  </Field>
                  <Field label="Manager password">
                    <Input
                      type="password"
                      value={approval.password}
                      onChange={(password) => setApproval((old) => ({ ...old, password }))}
                    />
                  </Field>
                </div>
              )}
              <Button
                disabled={action.busy || (retryApproval && (!approval.email || !approval.password))}
                onClick={retryInvoice}
              >
                Retry invoice
              </Button>
              {!cart.length && <Notice error={action.error} />}
            </div>
          )}
          <form
            onSubmit={submit}
            ref={checkoutForm}
            inert={Boolean(pending)}
            tabIndex={-1}
            aria-label={purchase ? 'Purchase invoice' : 'Current sale'}
          >
            <div className="cart-lines">
              {cart.length ? (
                cart.map((l, index) => (
                  <div key={l.id} className="cart-row">
                    <div className="cart-row-name">
                      <strong>{l.name}</strong>
                      <small>{l.sku}</small>
                      <button
                        type="button"
                        className="icon-btn remove"
                        aria-label={'Remove ' + l.name}
                        onClick={() => remove(l.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="cart-controls">
                      <div className="checkout-quantity">
                        {purchase && <span>Quantity</span>}
                        <div className="stepper">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              checkoutQuantity(l.qty) > 1
                                ? update(l.id, 'qty', String(checkoutQuantity(l.qty) - 1))
                                : remove(l.id)
                            }
                          >
                            <Minus size={14} />
                          </button>
                          <Input
                            aria-label={'Quantity ' + l.name}
                            inputMode="numeric"
                            value={l.qty}
                            onChange={(v) => update(l.id, 'qty', v)}
                            required
                          />
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() =>
                              update(l.id, 'qty', String((checkoutQuantity(l.qty) ?? 0) + 1))
                            }
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                      {purchase && l.kind === 'ML' && (
                        <Field label="Unit">
                          <Select
                            aria-label="Purchase unit"
                            value={l.purchase_unit}
                            onChange={(v) => {
                              update(l.id, 'purchase_unit', v);
                              update(
                                l.id,
                                'unit_price',
                                moneyInput(Number(l.avg_cost) * (v === 'L' ? 1000 : 1)),
                              );
                            }}
                            options={['ML', 'L']}
                          />
                        </Field>
                      )}
                      {purchase ? (
                        <Field label={'Purchase cost / ' + l.purchase_unit}>
                          <Input
                            aria-label={'Unit cost ' + l.name}
                            inputMode="decimal"
                            value={l.unit_price}
                            onChange={(v) => update(l.id, 'unit_price', v)}
                            required
                          />
                        </Field>
                      ) : (
                        <span className="muted">× {bdt(l.price)}</span>
                      )}
                      <strong className="line-total">
                        {purchase && <span>Line total </span>}
                        {checkoutCurrency(quoteLines[index].total)}
                      </strong>
                    </div>
                    {purchase && (
                      <div className="form-grid purchase-batch">
                        <Field label="Batch number (optional)">
                          <Input
                            aria-label={'Batch number · ' + l.name}
                            value={l.batch_number ?? ''}
                            onChange={(value) => update(l.id, 'batch_number', value)}
                          />
                        </Field>
                        {l.batch_number && (
                          <Field label="Expiry date">
                            <Input
                              type="date"
                              value={l.expiry_date ?? ''}
                              onChange={(value) => update(l.id, 'expiry_date', value)}
                            />
                          </Field>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="checkout-empty">
                  <ShoppingBag size={23} aria-hidden="true" />
                  <strong>Your invoice is empty</strong>
                  <span>
                    {purchase
                      ? 'Scan a barcode or select a product to receive stock.'
                      : 'Scan a barcode or select a product to start.'}
                  </span>
                </div>
              )}
            </div>
            {cart.length > 0 && (
              <div className="checkout-fields">
                <div className={purchase ? 'purchase-supplier' : 'form-grid sale-customer'}>
                  <CheckoutPartyLookup
                    supplier={purchase}
                    value={partySearch}
                    querying={querying}
                    matches={lookupMatches}
                    onChange={setPartySearch}
                    onChoose={(choice) => {
                      chooseParty(choice.id);
                      if (!purchase) setPartySearch(choice.phone);
                    }}
                    pendingMessage={
                      partyState.error ||
                      (partyState.loading
                        ? purchase
                          ? 'Loading suppliers…'
                          : 'Loading customers…'
                        : '')
                    }
                  />
                  <Field label={purchase ? 'Supplier' : 'Customer'}>
                    <Select
                      aria-label={purchase ? 'Supplier' : 'Customer'}
                      value={party}
                      onChange={chooseParty}
                      placeholder={
                        purchase
                          ? due > 0
                            ? 'Select supplier for this balance'
                            : 'No supplier (fully paid)'
                          : phone && partyOptions.length === 0
                            ? 'No matching customer'
                            : 'Walk-in customer'
                      }
                      options={opts(partyOptions)}
                    />
                  </Field>
                  {purchase && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setAddingSupplier(true)}
                    >
                      <Plus size={16} /> Add supplier
                    </Button>
                  )}
                  {purchase && selectedParty && (selectedParty.phone || selectedParty.due > 0) && (
                    <div className="purchase-supplier-details">
                      {selectedParty.phone && <span>{selectedParty.phone}</span>}
                      {selectedParty.due > 0 && (
                        <span>
                          Previous payable <strong>{bdt(selectedParty.due)}</strong>
                        </span>
                      )}
                    </div>
                  )}
                  {!purchase && (
                    <>
                      <Field label="Discount (BDT)">
                        <Input
                          inputMode="decimal"
                          value={
                            percent
                              ? discountCents === null
                                ? ''
                                : checkoutDecimal(discountCents)
                              : discount
                          }
                          onChange={(value) => editDiscount('amount', value)}
                        />
                      </Field>
                      <Field label="Discount (%)">
                        <Input
                          inputMode="decimal"
                          value={percent ? discount : percentText}
                          onChange={(value) => editDiscount('percent', value)}
                        />
                      </Field>
                    </>
                  )}
                </div>
                {purchase && <Notice error={partyState.error} />}
                {needsApproval && (
                  <div className="form-grid">
                    <Field label="Manager email">
                      <Input
                        type="email"
                        autoComplete="off"
                        value={approval.email}
                        onChange={(email) => setApproval((current) => ({ ...current, email }))}
                        required
                      />
                    </Field>
                    <Field label="Manager password">
                      <Input
                        type="password"
                        autoComplete="off"
                        value={approval.password}
                        onChange={(password) =>
                          setApproval((current) => ({ ...current, password }))
                        }
                        required
                      />
                    </Field>
                  </div>
                )}
                <label className="checkout-split">
                  <input
                    type="checkbox"
                    checked={split}
                    onChange={(e) => {
                      setSplit(e.target.checked);
                      request.current = null;
                    }}
                  />{' '}
                  Use multiple payment methods
                </label>
                {split ? (
                  <div className="form-grid">
                    {checkoutMethods.map(({ value, label }) => (
                      <Field label={label + ' (BDT)'} key={value}>
                        <Input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={tenders[value] ?? ''}
                          onChange={(amount) => {
                            setTenders((current) => ({ ...current, [value]: amount }));
                            request.current = null;
                          }}
                        />
                      </Field>
                    ))}
                  </div>
                ) : (
                  <div className="form-grid">
                    <Field label="Payment method">
                      <Select
                        value={method}
                        onChange={(v) => {
                          setMethod(v);
                          request.current = null;
                        }}
                        options={checkoutMethods}
                      />
                    </Field>
                    <Field label="Amount paid (BDT)">
                      <Input
                        inputMode="decimal"
                        value={paid}
                        placeholder={total === null ? undefined : checkoutDecimal(total)}
                        onChange={(v) => {
                          setPaid(v);
                          request.current = null;
                        }}
                      />
                    </Field>
                  </div>
                )}
                <details className="checkout-note">
                  <summary>{note ? 'Edit note' : 'Add note'}</summary>
                  <Field label="Note (optional)">
                    <Input
                      value={note}
                      onChange={(v) => {
                        setNote(v);
                        request.current = null;
                      }}
                      placeholder="Invoice reference / remarks"
                    />
                  </Field>
                </details>
                {totals}
                <Notice error={checkoutError || action.error} />
                <Button
                  className="checkout-submit"
                  disabled={!cart.length || action.busy || Boolean(pending || checkoutError)}
                  type="submit"
                >
                  <Check size={18} />
                  {action.busy
                    ? 'Processing…'
                    : purchase
                      ? 'Record purchase'
                      : 'Complete sale'}{' '}
                  <kbd className="checkout-shortcut">F9</kbd>
                </Button>
              </div>
            )}
          </form>
        </Card>
      </div>
      {addingSupplier && active && (
        <PartyForm
          data={{}}
          type="supplier"
          close={() => setAddingSupplier(false)}
          done={({ id }) => {
            chooseParty(id);
            reloadParties();
            setAddingSupplier(false);
          }}
        />
      )}
      {stockLookup && active && (
        <BranchStock product={stockLookup} close={() => setStockLookup(null)} />
      )}
      {receipt && active && (
        <InvoiceModal
          data={receipt}
          close={() => setReceipt(null)}
          user={user}
          done={async () => {
            state.reload();
            partyState.reload();
            setReceipt(await api('/documents/' + receipt.id));
          }}
        />
      )}
    </div>
  );
}
export function History({ purchase = false, user, navigate }) {
  const dates = useDates();
  const partyLabel = purchase ? 'Supplier' : 'Customer';
  const partyName = (row) => row.party_name || (purchase ? 'No supplier' : 'Walk-in');
  const [search, setSearch] = useState(''),
    [selected, setSelected] = useState(null),
    [error, setError] = useState('');
  const state = usePagedData(
    (purchase ? '/purchases' : '/sales') + dates.query + '&search=' + encodeURIComponent(search),
  );
  const show = async (id, code) => {
    setError('');
    try {
      const document = await api('/documents/' + id);
      if (code && invoiceReference(document) !== code)
        throw new Error('Invoice barcode does not match this invoice.');
      setSelected(document);
    } catch (e) {
      setError(e.message);
    }
  };
  const openScannedInvoice = (event) => {
    if (event.key !== 'Enter') return;
    const code = event.currentTarget.value.trim().toUpperCase();
    const match = /^([SP])-(\d{6,16})$/.exec(code);
    if (!match || !Number.isSafeInteger(Number(match[2]))) return;
    event.preventDefault();
    const scannedPurchase = match[1] === 'P';
    if (scannedPurchase !== purchase) {
      setError(
        'Scan this barcode in ' + (scannedPurchase ? 'Purchase history.' : 'Sales history.'),
      );
      return;
    }
    show(Number(match[2]), code);
  };
  const invoiceStatus = (r) => {
    const status = r.status === 'RETURNED' ? 'Returned' : invoiceDue(r) > 0 ? 'Due' : 'Paid';
    return (
      <Badge tone={{ Returned: 'neutral', Due: 'amber', Paid: 'green' }[status]}>{status}</Badge>
    );
  };
  return (
    <>
      <PageHeading
        title={purchase ? 'Purchase history' : 'Sales history'}
        actions={
          <Button onClick={() => navigate(purchase ? 'purchase' : 'pos')}>
            <Plus size={17} />
            {purchase ? 'New purchase' : 'New sale'}
          </Button>
        }
      />
      <Card className="invoice-history">
        <div className="invoice-history-filters">
          <SearchBox
            value={search}
            onChange={setSearch}
            onKeyDown={openScannedInvoice}
            placeholder="Search invoices"
          />
          <DateFilter {...dates} />
          <p>Search by invoice number or {partyLabel.toLowerCase()}, or scan an invoice barcode.</p>
        </div>
        <Notice error={error} />
        <DataState state={state}>
          {state.data?.length ? (
            <Table
              rows={state.data}
              columns={[
                {
                  label: 'Invoice',
                  render: (r) => (
                    <>
                      <button
                        type="button"
                        className="document-reference"
                        aria-label={'View invoice ' + invoiceReference(r)}
                        onClick={() => show(r.id)}
                      >
                        {invoiceReference(r)}
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                      <span className="invoice-history-meta">{date(r.created_at)}</span>
                      <span className="invoice-history-mobile-party">{partyName(r)}</span>
                    </>
                  ),
                },
                {
                  label: partyLabel,
                  className: 'invoice-history-party',
                  render: (r) => partyName(r),
                },
                {
                  label: 'Total',
                  right: true,
                  render: (r) => <strong>{bdt(r.total)}</strong>,
                },
                {
                  label: 'Status',
                  render: (r) => (
                    <>
                      {invoiceStatus(r)}
                      {invoiceDue(r) > 0 && (
                        <>
                          <span className="invoice-history-meta">{bdt(invoiceDue(r))} due</span>
                          {purchase && r.paid > 0 && (
                            <span className="invoice-history-meta">{bdt(r.paid)} paid</span>
                          )}
                        </>
                      )}
                    </>
                  ),
                },
              ]}
            />
          ) : (
            <div className="invoice-history-empty">
              <strong>{purchase ? 'No matching purchase invoices' : 'No matching invoices'}</strong>
              <p>Try a different search or date range.</p>
            </div>
          )}
          <Pagination state={state} />
        </DataState>
      </Card>
      {selected && (
        <InvoiceModal
          data={selected}
          close={() => setSelected(null)}
          user={user}
          done={() => {
            state.reload();
            show(selected.id);
          }}
        />
      )}
    </>
  );
}
export function InvoiceModal({ data: d, close, user, done }) {
  const reference = invoiceReference(d);
  const barcode = d.unavailable ? null : encodeBarcode(reference);
  const storageKey = 'scentdesk:payment:' + user.id + ':' + d.id;
  const [pendingPayment, setPendingPayment] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey));
    } catch {
      return null;
    }
  });
  const [payment, setPayment] = useState(false),
    [amount, setAmount] = useState(''),
    [method, setMethod] = useState('CASH');
  const action = useAction(async () => {
    setPayment(false);
    await done();
  });
  const due = invoiceDue(d);
  const savePendingPayment = (body) => {
    setPendingPayment(body);
    try {
      if (body) sessionStorage.setItem(storageKey, JSON.stringify(body));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // The pending request remains available in this dialog if storage is blocked.
    }
  };
  const submitPayment = (e) => {
    e.preventDefault();
    action.run(async () => {
      const body = pendingPayment ?? { amount, method, request_id: crypto.randomUUID() };
      savePendingPayment(body);
      try {
        const result = await api('/documents/' + d.id + '/payment', { method: 'POST', body });
        savePendingPayment(null);
        return result;
      } catch (error) {
        if (error.status === 400 || error.status === 404) savePendingPayment(null);
        throw error;
      }
    }, 'Payment recorded');
  };
  return (
    <Modal
      title={reference}
      subtitle={
        d.is_opening ? 'Opening balance' : d.type === 'SALE' ? 'Sales invoice' : 'Purchase invoice'
      }
      onClose={close}
      large
    >
      <div className="invoice-summary">
        <div>
          <small>Party</small>
          <strong>{d.party_name || 'Walk-in'}</strong>
        </div>
        <div>
          <small>Invoice date</small>
          <strong>{date(d.created_at)}</strong>
        </div>
        <Badge tone={d.status === 'RETURNED' ? 'neutral' : due ? 'amber' : 'green'}>
          {d.status === 'RETURNED' ? 'Returned' : due ? 'Outstanding' : 'Paid'}
        </Badge>
      </div>
      {barcode && (
        <figure className="invoice-barcode">
          <svg
            viewBox={`0 0 ${barcode.width} ${barcode.height}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={'Barcode ' + reference}
          >
            <rect width={barcode.width} height={barcode.height} fill="white" />
            <path d={barcode.path} fill="black" />
          </svg>
          <figcaption>{reference}</figcaption>
        </figure>
      )}
      {d.unavailable ? (
        <Notice error="Invoice was saved, but its details could not be loaded. Open history to retrieve the receipt." />
      ) : (
        <>
          <Table
            rows={d.lines}
            columns={[
              {
                label: 'Product',
                render: (l) => (
                  <>
                    <strong>{l.name}</strong>
                    <small className="cell-sub">{l.sku}</small>
                  </>
                ),
              },
              { label: 'Qty', right: true, render: (l) => qty(l.qty) + ' ' + (l.unit || '') },
              { label: 'Unit price', right: true, render: (l) => bdt(l.unit_price) },
              { label: 'Total', right: true, render: (l) => bdt(l.total) },
            ]}
          />
          <div className="invoice-totals">
            <div>
              Subtotal <b>{bdt(d.subtotal)}</b>
            </div>
            <div>
              Discount <b>{bdt(d.discount)}</b>
            </div>
            <div>
              Total <b>{bdt(d.total)}</b>
            </div>
            <div>
              Paid <b>{bdt(d.paid)}</b>
            </div>
            <div>
              Due <b>{bdt(due)}</b>
            </div>
          </div>
          {d.payments?.length > 0 && (
            <>
              <h3>Payment history</h3>
              <Table
                rows={d.payments}
                columns={[
                  { label: 'Method', field: 'method' },
                  { label: 'Amount', render: (r) => bdt(r.amount) },
                  { label: 'Date', render: (r) => date(r.created_at) },
                ]}
              />
            </>
          )}
          {d.returns?.length > 0 && (
            <>
              <h3>Item returns & exchanges</h3>
              <Table
                rows={d.returns}
                columns={[
                  { label: 'Date', render: (r) => date(r.created_at) },
                  { label: 'Returned value', render: (r) => bdt(r.total) },
                  {
                    label: 'Refund',
                    render: (r) =>
                      r.refunds.map((part) => bdt(part.amount) + ' ' + part.method).join(', ') ||
                      'Applied to due',
                  },
                  {
                    label: 'Replacement invoice',
                    render: (r) =>
                      r.replacement_id
                        ? invoiceReference({ type: 'SALE', id: r.replacement_id })
                        : '—',
                  },
                ]}
              />
            </>
          )}
        </>
      )}
      <Notice error={action.error} success={action.success} />
      {!d.unavailable && !d.receipt && (
        <p className="small-note">
          This invoice predates receipt snapshots. Printing uses the current store and customer
          details.
        </p>
      )}
      {payment && (
        <form className="inline-panel" onSubmit={submitPayment}>
          <h3>Record payment</h3>
          {pendingPayment && !action.busy && (
            <p>Retry to confirm whether this payment was recorded.</p>
          )}
          <div className="form-grid">
            <Field label="Amount (BDT)">
              <Input
                type="number"
                min=".01"
                max={due / 100}
                step=".01"
                value={pendingPayment?.amount ?? amount}
                onChange={setAmount}
                disabled={Boolean(pendingPayment)}
                required
              />
            </Field>
            <Field label="Payment method">
              <Select
                value={pendingPayment?.method ?? method}
                onChange={setMethod}
                options={d.type === 'SALE' && !pendingPayment ? saleTenderMethods : tenderMethods}
                disabled={Boolean(pendingPayment)}
              />
            </Field>
          </div>
          <FormFooter
            busy={action.busy}
            onClose={() => setPayment(false)}
            label={pendingPayment ? 'Retry payment' : 'Record payment'}
          />
        </form>
      )}
      <div className="form-footer">
        <Button variant="secondary" onClick={close}>
          Close
        </Button>
        {!d.unavailable && (
          <Button variant="secondary" onClick={() => printReceipt(d, invoiceReference(d))}>
            <Printer size={16} /> Print receipt
          </Button>
        )}
        {user.role !== 'cashier' && !d.unavailable && !payment && (due > 0 || pendingPayment) && (
          <Button
            onClick={() => {
              setAmount(moneyInput(due));
              setPayment(true);
            }}
          >
            {pendingPayment ? 'Review pending payment' : 'Record payment'}
          </Button>
        )}
      </div>
    </Modal>
  );
}
