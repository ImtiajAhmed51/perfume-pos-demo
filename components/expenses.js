'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  api,
  bdt,
  Button,
  Card,
  date,
  DateFilter,
  DataState,
  Field,
  FormFooter,
  Input,
  Modal,
  Notice,
  PageHeading,
  Pagination,
  Select,
  Table,
  today,
  useAction,
  useDates,
  usePagedData,
} from './ui';

const methods = [
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK', label: 'Bank' },
  { value: 'MOBILE', label: 'Mobile wallet' },
];
const methodLabel = (method) => methods.find(({ value }) => value === method)?.label ?? method;

export default function Expenses() {
  const dates = useDates(today());
  const state = usePagedData('/expenses' + dates.query);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeading
        title="Branch expenses"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> Record expense
          </Button>
        }
      />
      <Card title="Expense history">
        <div className="toolbar">
          <DateFilter {...dates} />
        </div>
        <DataState state={state}>
          <Table
            rows={state.data || []}
            empty="No expenses in this period"
            columns={[
              { label: 'Date', render: (row) => date(row.created_at) },
              { label: 'Category', field: 'category' },
              { label: 'Payment method', render: (row) => methodLabel(row.method) },
              { label: 'Note', field: 'note' },
              { label: 'Amount', right: true, render: (row) => bdt(row.amount) },
            ]}
          />
          <Pagination state={state} />
        </DataState>
      </Card>
      {adding && (
        <ExpenseForm
          close={() => setAdding(false)}
          saved={() => {
            setAdding(false);
            state.reload();
          }}
        />
      )}
    </>
  );
}

function ExpenseForm({ close, saved }) {
  const [form, setForm] = useState(() => ({
    category: '',
    amount: '',
    note: '',
    method: 'CASH',
    request_id: crypto.randomUUID(),
  }));
  const edit = (key, value) =>
    setForm((current) => ({
      ...current,
      [key]: value,
      request_id: crypto.randomUUID(),
    }));
  const action = useAction(saved);
  return (
    <Modal title="Record branch expense" onClose={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(() => api('/expenses', { method: 'POST', body: form }));
        }}
      >
        <Field label="Category">
          <Input
            required
            maxLength={100}
            value={form.category}
            onChange={(value) => edit('category', value)}
          />
        </Field>
        <Field label="Amount (BDT)">
          <Input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={form.amount}
            onChange={(value) => edit('amount', value)}
          />
        </Field>
        <Field label="Payment method">
          <Select
            options={methods}
            value={form.method}
            onChange={(value) => edit('method', value)}
          />
        </Field>
        <Field label="Note (optional)">
          <Input maxLength={255} value={form.note} onChange={(value) => edit('note', value)} />
        </Field>
        <Notice error={action.error} />
        <FormFooter busy={action.busy} onClose={close} label="Record expense" />
      </form>
    </Modal>
  );
}
