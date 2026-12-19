'use client';
import { useRef, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import {
  api,
  Badge,
  Button,
  Card,
  DataState,
  date,
  Field,
  FormFooter,
  Input,
  methods,
  moneyInput,
  Modal,
  Notice,
  opts,
  PageHeading,
  qty,
  SearchBox,
  Select,
  Table,
  useAction,
  useData,
} from './ui';

const orderStatuses = {
  OPEN: { label: 'Open', tone: 'amber' },
  RECEIVED: { label: 'Received', tone: 'green' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

function OrderStatus({ status }) {
  const { label, tone } = orderStatuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export default function Procurement() {
  const orders = useData('/purchase-orders');
  const reorder = useData('/reorder');
  const [view, setView] = useState(null);
  const [creating, setCreating] = useState(null);
  const [receiving, setReceiving] = useState(false);
  const loadOrder = async (id) => setView(await api('/purchase-orders/' + id));
  const action = useAction();
  const reload = () => {
    orders.reload();
    reorder.reload();
  };
  return (
    <>
      <PageHeading
        title="Purchase orders"
        actions={
          <Button onClick={() => setCreating({})}>
            <Plus size={17} /> New purchase order
          </Button>
        }
      />
      <div className="procurement-layout">
        <Card title="Reorder list" className="stock-list reorder-list">
          <DataState state={reorder}>
            {reorder.data?.length ? (
              <Table
                rows={reorder.data}
                columns={[
                  {
                    label: 'Product',
                    render: (r) => (
                      <>
                        <strong>{r.name}</strong>
                        <small className="stock-list-meta">{r.sku}</small>
                        <small className="stock-list-meta">
                          {qty(r.available)} sellable · {qty(r.on_order)} on order
                        </small>
                      </>
                    ),
                  },
                  {
                    label: 'Suggested reorder',
                    right: true,
                    render: (r) =>
                      r.suggested > 0 ? (
                        <>
                          <strong>
                            {qty(r.suggested)} {r.kind === 'ML' ? 'ML' : 'PCS'}
                          </strong>
                          <button
                            className="document-reference reorder-action"
                            type="button"
                            aria-label={'Start order for ' + r.name}
                            onClick={() => setCreating(r)}
                          >
                            Start order <ChevronRight size={14} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <small className="stock-list-meta">Covered by orders</small>
                      ),
                  },
                ]}
              />
            ) : (
              <p className="stock-list-empty">No low-stock products to reorder.</p>
            )}
          </DataState>
        </Card>
        <Card title="Supplier orders" className="stock-list supplier-orders">
          <Notice error={action.error} />
          <DataState state={orders}>
            {orders.data?.length ? (
              <Table
                rows={orders.data}
                columns={[
                  {
                    label: 'Order',
                    render: (r) => (
                      <>
                        <button
                          className="document-reference"
                          type="button"
                          aria-label={'View order PO-' + r.id}
                          disabled={action.busy}
                          onClick={() => action.run(() => loadOrder(r.id), '')}
                        >
                          PO-{r.id} <ChevronRight size={14} aria-hidden="true" />
                        </button>
                        <span className="stock-list-meta">{r.supplier}</span>
                      </>
                    ),
                  },
                  {
                    label: 'Expected delivery',
                    render: (r) =>
                      r.expected_date ? (
                        <time dateTime={r.expected_date}>{r.expected_date}</time>
                      ) : (
                        <span className="stock-list-meta">No date set</span>
                      ),
                  },
                  { label: 'Status', render: (r) => <OrderStatus status={r.status} /> },
                ]}
              />
            ) : (
              <p className="stock-list-empty">No supplier orders yet.</p>
            )}
          </DataState>
        </Card>
      </div>
      {creating && (
        <OrderForm
          suggestion={creating}
          onClose={() => setCreating(null)}
          done={async (result) => {
            setCreating(null);
            reload();
            await loadOrder(result.id);
          }}
        />
      )}
      {view && !receiving && (
        <Modal title={'PO-' + view.id + ' · ' + view.supplier} onClose={() => setView(null)} large>
          <div className="order-detail-summary">
            <OrderStatus status={view.status} />
            {view.expected_date && <span>Expected {view.expected_date}</span>}
          </div>
          {view.note && <p className="order-detail-note">{view.note}</p>}
          <div className="order-detail-table">
            <Table
              rows={view.lines}
              columns={[
                { label: 'Product', field: 'name' },
                {
                  label: 'Ordered',
                  right: true,
                  render: (r) => qty(r.qty) + (r.kind === 'ML' ? ' ML' : ' PCS'),
                },
                { label: 'Received', right: true, render: (r) => qty(r.received_qty) },
                { label: 'Remaining', right: true, render: (r) => qty(r.qty - r.received_qty) },
              ]}
            />
          </div>
          {view.receipts.length > 0 && (
            <p className="small-note">
              Purchase invoices{' '}
              {view.receipts.map((r) => 'P-' + String(r.id).padStart(6, '0')).join(', ')}
            </p>
          )}
          <Notice error={action.error} />
          {view.status === 'OPEN' && (
            <div className="form-footer">
              <Button
                variant="secondary"
                disabled={action.busy}
                onClick={() => {
                  if (confirm('Cancel the outstanding quantities on this order?'))
                    action.run(async () => {
                      await api('/purchase-orders/' + view.id + '/cancel', { method: 'POST' });
                      reload();
                      await loadOrder(view.id);
                    });
                }}
              >
                Cancel outstanding order
              </Button>
              <Button onClick={() => setReceiving(true)}>Receive shipment</Button>
            </div>
          )}
        </Modal>
      )}
      {view && receiving && (
        <ReceiveForm
          order={view}
          onClose={() => setReceiving(false)}
          done={async () => {
            setReceiving(false);
            reload();
            await loadOrder(view.id);
          }}
        />
      )}
    </>
  );
}

function requestId(ref, data) {
  const signature = JSON.stringify(data);
  if (ref.current?.signature !== signature) ref.current = { signature, key: crypto.randomUUID() };
  return ref.current.key;
}

function OrderForm({ suggestion, onClose, done }) {
  const inventory = useData('/products');
  return (
    <Modal title="New purchase order" onClose={onClose} large>
      <DataState state={inventory}>
        <OrderFields
          inventory={inventory.data || []}
          suggestion={suggestion}
          onClose={onClose}
          done={done}
        />
      </DataState>
    </Modal>
  );
}

const orderLine = (product, quantity = 1) => ({
  product_id: product.id,
  name: product.name,
  kind: product.kind,
  qty: String(quantity),
  unit_cost: moneyInput(product.avg_cost),
});

function OrderFields({ inventory, suggestion, onClose, done }) {
  const parties = useData('/parties');
  const [supplier, setSupplier] = useState('');
  const [expected, setExpected] = useState('');
  const [note, setNote] = useState('');
  const [selection, setSelection] = useState('');
  const [lines, setLines] = useState(() => {
    const product = inventory.find(
      (p) => p.id === suggestion.id && p.active && p.kind !== 'VARIANT',
    );
    return product ? [orderLine(product, suggestion.suggested)] : [];
  });
  const request = useRef();
  const action = useAction(done);
  const update = (id, fields) =>
    setLines((before) => before.map((r) => (r.product_id === id ? { ...r, ...fields } : r)));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = {
          supplier_id: supplier,
          expected_date: expected || undefined,
          note,
          lines: lines.map(({ product_id, qty, unit_cost }) => ({ product_id, qty, unit_cost })),
        };
        action.run(() =>
          api('/purchase-orders', {
            method: 'POST',
            body: { ...data, request_id: requestId(request, data) },
          }),
        );
      }}
    >
      <div className="form-grid">
        <Field label="Supplier">
          <Select
            aria-label="Supplier"
            placeholder="Select supplier"
            value={supplier}
            onChange={setSupplier}
            options={opts((parties.data || []).filter((p) => p.active && p.type === 'supplier'))}
            required
          />
        </Field>
        <Field label="Expected delivery">
          <Input type="date" value={expected} onChange={setExpected} />
        </Field>
      </div>
      <div className="order-product-picker">
        <Select
          aria-label="Product to order"
          placeholder="Select product"
          value={selection}
          onChange={setSelection}
          options={opts(
            inventory.filter(
              (p) => p.active && p.kind !== 'VARIANT' && !lines.some((l) => l.product_id === p.id),
            ),
          )}
        />
        <Button
          type="button"
          disabled={!selection}
          onClick={() => {
            const product = inventory.find((p) => String(p.id) === selection);
            if (!product) return;
            setLines((before) => [...before, orderLine(product)]);
            setSelection('');
          }}
        >
          Add product
        </Button>
      </div>
      {lines.map((line) => (
        <div className="order-form-line" key={line.product_id}>
          <div className="order-form-line-header">
            <strong>{line.name}</strong>
            <Button
              type="button"
              variant="ghost"
              aria-label={'Remove ' + line.name}
              onClick={() =>
                setLines((before) => before.filter((r) => r.product_id !== line.product_id))
              }
            >
              Remove
            </Button>
          </div>
          <div className="form-grid">
            <Field label={line.kind === 'ML' ? 'Quantity (ML)' : 'Quantity (PCS)'}>
              <Input
                aria-label={line.name + (line.kind === 'ML' ? ' (ml)' : ' (pcs)')}
                type="number"
                min="1"
                step="1"
                value={line.qty}
                required
                onChange={(qty) => update(line.product_id, { qty })}
              />
            </Field>
            <Field label="Estimated cost per unit (BDT)">
              <Input
                type="number"
                min="0"
                step=".01"
                value={line.unit_cost}
                required
                onChange={(unit_cost) => update(line.product_id, { unit_cost })}
              />
            </Field>
          </div>
        </div>
      ))}
      <Field label="Notes">
        <Input value={note} onChange={setNote} />
      </Field>
      <Notice error={action.error} />
      <FormFooter
        onClose={onClose}
        busy={action.busy}
        disabled={!lines.length}
        label="Create purchase order"
      />
    </form>
  );
}

function ReceiveForm({ order, onClose, done }) {
  const [lines, setLines] = useState({});
  const [paid, setPaid] = useState('0');
  const [method, setMethod] = useState('CASH');
  const request = useRef();
  const action = useAction(done);
  const selected = Object.entries(lines).filter(([, line]) => Number(line.qty) > 0);
  const update = (id, value) =>
    setLines((before) => ({ ...before, [id]: { ...before[id], ...value } }));
  return (
    <Modal title={'Receive PO-' + order.id} onClose={onClose} large>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = {
            paid,
            method,
            lines: selected.map(([line_id, line]) => ({
              line_id,
              qty: line.qty,
              unit_cost: line.unit_cost || undefined,
              ...(line.batch
                ? { batch: { number: line.batch, expiry: line.expiry || undefined } }
                : {}),
            })),
          };
          action.run(() =>
            api('/purchase-orders/' + order.id + '/receive', {
              method: 'POST',
              body: { ...data, request_id: requestId(request, data) },
            }),
          );
        }}
      >
        {order.lines
          .filter((line) => line.qty > line.received_qty)
          .map((line) => (
            <div className="form-grid" key={line.id}>
              <Field
                label={line.name + (line.kind === 'ML' ? ' received (ml)' : ' received (pcs)')}
              >
                <Input
                  type="number"
                  min="0"
                  max={line.qty - line.received_qty}
                  step="1"
                  onChange={(qty) => update(line.id, { qty })}
                  value={lines[line.id]?.qty ?? ''}
                />
              </Field>
              <Field label="Actual unit cost (BDT)">
                <Input
                  type="number"
                  min="0"
                  step=".01"
                  placeholder={moneyInput(line.unit_cost)}
                  onChange={(unit_cost) => update(line.id, { unit_cost })}
                  value={lines[line.id]?.unit_cost ?? ''}
                />
              </Field>
              <Field label="Batch number">
                <Input
                  onChange={(batch) => update(line.id, { batch })}
                  value={lines[line.id]?.batch ?? ''}
                />
              </Field>
              {lines[line.id]?.batch && (
                <Field label="Expiry date">
                  <Input
                    type="date"
                    onChange={(expiry) => update(line.id, { expiry })}
                    value={lines[line.id]?.expiry ?? ''}
                  />
                </Field>
              )}
            </div>
          ))}
        <div className="form-grid">
          <Field label="Amount paid (BDT)">
            <Input type="number" min="0" step=".01" value={paid} onChange={setPaid} required />
          </Field>
          <Field label="Payment method">
            <Select value={method} onChange={setMethod} options={methods} />
          </Field>
        </div>
        <Notice error={action.error} />
        <FormFooter
          onClose={onClose}
          busy={action.busy}
          disabled={!selected.length}
          label="Receive and post purchase"
        />
      </form>
    </Modal>
  );
}

export function StockBatches({ navigate }) {
  const batches = useData('/stock-batches');
  const [expiry, setExpiry] = useState('');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = (batches.data || []).filter(
    (r) =>
      [r.name, r.sku, r.batch_no].join(' ').toLowerCase().includes(query) &&
      (!expiry ||
        (r.days_left !== null &&
          (expiry === 'expired'
            ? r.days_left < 0
            : r.days_left >= 0 && r.days_left <= Number(expiry)))),
  );
  return (
    <>
      <PageHeading title="Stock batches" />
      <Card className="stock-list stock-batches">
        <div className="stock-list-filters">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search product, SKU or batch"
          />
          <Select
            aria-label="Expiry window"
            value={expiry}
            onChange={setExpiry}
            placeholder="All expiry dates"
            options={[
              { value: 'expired', label: 'Expired' },
              { value: '30', label: 'Within 30 days' },
              { value: '90', label: 'Within 90 days' },
            ]}
          />
        </div>
        <DataState state={batches}>
          {rows.length ? (
            <Table
              rows={rows}
              columns={[
                {
                  label: 'Product',
                  render: (r) => (
                    <>
                      <strong>{r.name}</strong>
                      <small className="stock-list-meta">{r.sku}</small>
                      <small className="stock-list-note">
                        Batch <strong>{r.batch_no}</strong>
                      </small>
                    </>
                  ),
                },
                {
                  label: 'In batch',
                  render: (r) => (
                    <>
                      <strong>
                        {qty(r.qty)} {r.kind === 'ML' ? 'ML' : 'PCS'}
                      </strong>
                      <small className="stock-list-meta">Received {date(r.received_at)}</small>
                      <small className="stock-list-meta">
                        {r.age} {Number(r.age) === 1 ? 'day' : 'days'} in stock
                      </small>
                    </>
                  ),
                },
                {
                  label: 'Expiry',
                  render: (r) =>
                    r.days_left === null ? (
                      <small className="stock-list-meta">No expiry date</small>
                    ) : (
                      <>
                        <time dateTime={r.expiry_date}>{r.expiry_date}</time>
                        <div className="stock-list-meta">
                          {r.days_left < 0 ? (
                            <Badge tone="red">Expired</Badge>
                          ) : r.days_left <= 30 ? (
                            <Badge tone="amber">
                              {r.days_left === 0
                                ? 'Expires today'
                                : r.days_left + (r.days_left === 1 ? ' day left' : ' days left')}
                            </Badge>
                          ) : (
                            r.days_left + ' days left'
                          )}
                        </div>
                      </>
                    ),
                },
              ]}
            />
          ) : (
            <div className="stock-list-empty">
              {query || expiry ? (
                'No batches match these filters.'
              ) : (
                <>
                  <strong>No batches in stock</strong>
                  <p>
                    Enter a batch number when receiving stock to track its quantity and expiry here.
                  </p>
                  <Button variant="secondary" onClick={() => navigate('purchase')}>
                    New purchase
                  </Button>
                </>
              )}
            </div>
          )}
        </DataState>
      </Card>
    </>
  );
}
