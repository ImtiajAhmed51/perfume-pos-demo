'use client';
import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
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
  date,
} from './ui';
const reasons = [
  { value: 'COUNT', label: 'Physical stock count' },
  { value: 'GAIN', label: 'Stock increase' },
  { value: 'LOSS', label: 'Stock decrease' },
  { value: 'DAMAGE', label: 'Damage' },
  { value: 'LEAKAGE', label: 'Leakage' },
  { value: 'EVAPORATION', label: 'Evaporation' },
  { value: 'EXPIRED', label: 'Expired stock' },
];
const movementReasons = [
  { value: 'OPENING', label: 'Opening stock' },
  { value: 'SALE', label: 'Sale' },
  { value: 'PURCHASE', label: 'Purchase' },
  { value: 'SALE_RETURN', label: 'Sale return' },
  { value: 'PURCHASE_RETURN', label: 'Purchase return' },
  { value: 'TRANSFER_OUT', label: 'Transfer dispatched' },
  { value: 'TRANSFER_IN', label: 'Transfer received' },
  { value: 'TESTER', label: 'Tester consumption' },
  { value: 'SAMPLE', label: 'Free sample' },
  ...reasons,
];
export function Stock() {
  const products = useData('/products'),
    dates = useDates(),
    [open, setOpen] = useState(false),
    [search, setSearch] = useState(''),
    [reason, setReason] = useState('');
  const state = usePagedData(
    '/movements' +
      dates.query +
      '&search=' +
      encodeURIComponent(search) +
      (reason ? '&reason=' + encodeURIComponent(reason) : ''),
  );
  return (
    <>
      <PageHeading
        title="Stock movements"
        actions={
          <Button onClick={() => setOpen(true)}>
            <SlidersHorizontal size={17} /> Adjust stock
          </Button>
        }
      />
      <Card className="stock-list stock-movements">
        <div className="stock-list-filters">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search product, SKU or note"
          />
          <Select
            aria-label="Movement reason"
            value={reason}
            onChange={setReason}
            placeholder="All reasons"
            options={movementReasons}
          />
          <DateFilter {...dates} />
        </div>
        <DataState state={state}>
          {state.data?.length ? (
            <Table
              rows={state.data}
              columns={[
                {
                  label: 'Product',
                  render: (r) => (
                    <>
                      <strong>{r.name}</strong>
                      <small className="stock-list-meta">{r.sku}</small>
                      <small className="stock-list-meta">{date(r.created_at)}</small>
                    </>
                  ),
                },
                {
                  label: 'Reason',
                  render: (r) => (
                    <>
                      <Badge>
                        {movementReasons.find(({ value }) => value === r.reason)?.label ??
                          r.reason.replaceAll('_', ' ')}
                      </Badge>
                      <small className="stock-list-meta">{r.operator}</small>
                      {r.note && <small className="stock-list-note">{r.note}</small>}
                    </>
                  ),
                },
                {
                  label: 'Stock change',
                  right: true,
                  render: (r) => (
                    <>
                      <strong
                        className={
                          r.qty_delta < 0 ? 'negative' : r.qty_delta > 0 ? 'positive' : undefined
                        }
                      >
                        {r.qty_delta > 0 ? '+' : ''}
                        {qty(r.qty_delta)} {r.kind === 'ML' ? 'ML' : 'PCS'}
                      </strong>
                      <small className="stock-list-meta">
                        Value <span>{bdt(r.value_delta)}</span>
                      </small>
                      <small className="stock-list-meta">
                        Balance{' '}
                        <span>
                          {qty(r.stock_after)} {r.kind === 'ML' ? 'ML' : 'PCS'}
                        </span>
                      </small>
                    </>
                  ),
                },
              ]}
            />
          ) : (
            <p className="stock-list-empty">No stock movements match these filters.</p>
          )}
          <Pagination state={state} />
        </DataState>
      </Card>
      {open && (
        <AdjustmentForm
          products={products.data || []}
          close={() => setOpen(false)}
          done={() => {
            setOpen(false);
            products.reload();
            state.reload();
          }}
        />
      )}
    </>
  );
}
function AdjustmentForm({ products, close, done }) {
  const batches = useData('/stock-batches');
  const [id, setId] = useState(''),
    [reason, setReason] = useState('COUNT'),
    [batch, setBatch] = useState(''),
    [q, setQ] = useState(''),
    [cost, setCost] = useState('0'),
    [note, setNote] = useState('');
  const action = useAction(done),
    p = products.find((p) => p.id === Number(id)),
    gain = reason === 'GAIN' || (reason === 'COUNT' && p && Number(q) > p.stock);
  return (
    <Modal
      title="Stock adjustment"
      subtitle="Adjust underlying stock only. Every change is recorded."
      onClose={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(() =>
            api('/adjustments', {
              method: 'POST',
              body: {
                product_id: id,
                reason,
                qty: q,
                unit_cost: cost,
                note,
                ...(!gain && batch ? { batch_id: batch } : {}),
              },
            }),
          );
        }}
      >
        <Notice error={action.error} />
        <Field label="Product">
          <Select
            value={id}
            onChange={(v) => {
              setId(v);
              const p = products.find((x) => x.id === Number(v));
              setCost(moneyInput(p?.avg_cost));
              setQ('');
              setBatch('');
            }}
            placeholder="Select physical stock item"
            options={opts(products.filter((p) => p.kind !== 'VARIANT'))}
            required
          />
        </Field>
        {p && (
          <div className="info-box">
            Current stock:{' '}
            <strong>
              {qty(p.stock)} {p.kind === 'ML' ? 'ML' : 'PCS'}
            </strong>{' '}
            · Cost: {bdt(p.avg_cost)} / unit
          </div>
        )}
        <Field label="Reason">
          <Select
            value={reason}
            onChange={(value) => {
              setReason(value);
              setBatch('');
            }}
            options={reasons}
          />
        </Field>
        {p && !gain && (batches.data || []).some((row) => row.product_id === p.id) && (
          <Field label="Batch to reduce">
            <Select
              value={batch}
              onChange={setBatch}
              placeholder="Default batch order"
              options={(batches.data || [])
                .filter((row) => row.product_id === p.id)
                .map((row) => ({
                  value: String(row.id),
                  label: row.batch_no + ' · ' + qty(row.qty) + ' in stock',
                }))}
            />
          </Field>
        )}
        <Field label={reason === 'COUNT' ? 'Actual counted quantity' : 'Quantity to adjust'}>
          <Input
            type="number"
            required
            min={reason === 'COUNT' ? 0 : 1}
            value={q}
            onChange={setQ}
          />
        </Field>
        {gain && (
          <Field label="Cost per added unit (BDT)">
            <Input type="number" required min="0" step=".01" value={cost} onChange={setCost} />
          </Field>
        )}
        <Field label="Reason / remarks">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
            placeholder="Describe the adjustment"
            rows={3}
          />
        </Field>
        <FormFooter busy={action.busy} onClose={close} label="Post adjustment" />
      </form>
    </Modal>
  );
}
