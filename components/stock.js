'use client';
import { useState } from 'react';
import {
  usePagedData,
  Pagination,
  DataState,
  PageHeading,
  Card,
  Table,
  SearchBox,
  Select,
  bdt,
  qty,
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
  const dates = useDates(),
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
      <PageHeading title="Stock movements" />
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
    </>
  );
}
