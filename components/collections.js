'use client';
import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  api,
  bdt,
  Button,
  Card,
  DataState,
  date,
  Field,
  Notice,
  PageHeading,
  Select,
  Table,
  useAction,
  useData,
} from './ui';

const reference = (document) =>
  (document.type === 'SALE' ? 'S' : 'P') + '-' + String(document.id).padStart(6, '0');
const settledDue = (doc) =>
  doc.status === 'RETURNED' ? 0 : doc.total - doc.paid - doc.returned_total + doc.refunded;
const inBdt = (poisha) => (Number(poisha) / 100).toFixed(2);
const csvCell = (value) => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
};

function downloadStatement(statement) {
  const references = new Map(statement.documents.map((doc) => [doc.id, reference(doc)]));
  const lines = [
    ['Party', statement.party.name],
    ['Phone', statement.party.phone],
    [],
    [
      'Invoice',
      'Date',
      'Status',
      'Total BDT',
      'Paid BDT',
      'Returned BDT',
      'Refunded BDT',
      'Outstanding BDT',
    ],
    ...statement.documents.map((doc) => [
      reference(doc),
      date(doc.created_at),
      doc.is_opening ? 'Opening balance' : doc.status,
      inBdt(doc.total),
      inBdt(doc.paid),
      inBdt(doc.returned_total),
      inBdt(doc.refunded),
      inBdt(settledDue(doc)),
    ]),
    [],
    ['Payment for', 'Date', 'Method', 'Amount BDT'],
    ...statement.payments.map((payment) => [
      references.get(payment.document_id),
      date(payment.created_at),
      payment.method,
      inBdt(payment.amount),
    ]),
    [],
    ['Return for', 'Date', 'Returned BDT', 'Refunded BDT'],
    ...statement.returns.map((entry) => [
      references.get(entry.document_id),
      date(entry.created_at),
      inBdt(entry.total),
      inBdt(entry.refunds.reduce((sum, part) => sum + part.amount, 0)),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['\ufeff', lines.map((line) => line.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'party-statement.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Collections({ isAdmin }) {
  const state = useData('/collections');
  const parties = useData('/parties');
  const [type, setType] = useState('SALE');
  const [selected, setSelected] = useState('');
  const [age, setAge] = useState('0');
  const action = useAction(downloadStatement);
  const rows = (state.data || []).filter(
    (entry) => entry.type === type && entry.age >= Number(age),
  );
  const supplier = type === 'PURCHASE';
  return (
    <>
      <PageHeading title="Outstanding balances" />
      <div className="collections-layout">
        <Card
          className="finance-card"
          title="Aged balances"
          actions={
            state.data && (
              <div className="collections-total">
                <span>Total outstanding</span>
                <strong>{bdt(rows.reduce((sum, entry) => sum + Number(entry.due), 0))}</strong>
              </div>
            )
          }
        >
          <div className="collections-filters">
            {isAdmin && (
              <Field label="Balance type">
                <Select
                  aria-label="Balance type"
                  value={type}
                  onChange={setType}
                  options={[
                    { value: 'SALE', label: 'Customer receivables' },
                    { value: 'PURCHASE', label: 'Supplier payables' },
                  ]}
                />
              </Field>
            )}
            <Field label="Invoice age">
              <Select
                aria-label="Invoice age"
                value={age}
                onChange={setAge}
                options={[
                  { value: '0', label: 'Any age' },
                  ...[30, 60, 90].map((days) => ({ value: String(days), label: days + '+ days' })),
                ]}
              />
            </Field>
          </div>
          <DataState state={state}>
            {rows.length ? (
              <Table
                rows={rows}
                columns={[
                  {
                    label: supplier ? 'Supplier' : 'Customer',
                    render: (r) => (
                      <>
                        <strong>{r.party_name}</strong>
                        {r.phone && <small className="finance-meta">{r.phone}</small>}
                      </>
                    ),
                  },
                  {
                    label: 'Reference',
                    render: (r) => (
                      <>
                        <strong>{reference(r)}</strong>
                        {r.is_opening && <small className="finance-meta">Opening balance</small>}
                        <small className="finance-meta">{date(r.created_at)}</small>
                        <small className="finance-meta">
                          {r.age} {Number(r.age) === 1 ? 'day' : 'days'} old
                        </small>
                      </>
                    ),
                  },
                  {
                    label: 'Amount due',
                    right: true,
                    render: (r) => <strong>{bdt(r.due)}</strong>,
                  },
                ]}
              />
            ) : (
              <p className="stock-list-empty">
                {age !== '0'
                  ? 'No balances match this invoice age.'
                  : supplier
                    ? 'No outstanding supplier balances.'
                    : 'No outstanding customer balances.'}
              </p>
            )}
          </DataState>
        </Card>
        <Card title="Party statement" className="finance-card">
          <DataState state={parties}>
            {parties.data?.length ? (
              <div className="statement-download">
                <Field label={isAdmin ? 'Customer or supplier' : 'Customer'}>
                  <Select
                    aria-label="Party"
                    placeholder="Choose a contact"
                    options={parties.data.map((p) => ({
                      value: p.id,
                      label: p.name + (p.type === 'supplier' ? ' · Supplier' : ' · Customer'),
                    }))}
                    value={selected}
                    onChange={setSelected}
                  />
                </Field>
                <Button
                  disabled={!selected || action.busy}
                  onClick={() =>
                    action.run(
                      () => api('/parties/' + selected + '/statement'),
                      'Statement downloaded',
                    )
                  }
                >
                  <Download size={16} aria-hidden="true" />{' '}
                  {action.busy ? 'Preparing…' : 'Download CSV'}
                </Button>
              </div>
            ) : (
              <p className="stock-list-empty">
                {isAdmin
                  ? 'Add a customer or supplier to download their statement.'
                  : 'Add a customer to download their statement.'}
              </p>
            )}
          </DataState>
          <Notice error={action.error} />
        </Card>
      </div>
    </>
  );
}
