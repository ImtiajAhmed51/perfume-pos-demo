'use client';
import { useState } from 'react';
import {
  api,
  Badge,
  bdt,
  Button,
  Card,
  date,
  DateFilter,
  DataState,
  Field,
  Input,
  Notice,
  PageHeading,
  Table,
  today,
  useAction,
  useData,
  useDates,
} from './ui';

const wallets = [
  { key: 'cash', label: 'Cash drawer', short: 'Cash' },
  { key: 'bank', label: 'Bank movement', short: 'Bank' },
  { key: 'mobile', label: 'Mobile wallet movement', short: 'Mobile' },
];
const difference = (row, key) => Number(row['counted_' + key]) - Number(row['expected_' + key]);

function Differences({ values }) {
  return (
    <dl className="shift-differences">
      {wallets.map(({ key, short }) => (
        <div key={key}>
          <dt>{short}</dt>
          <dd className={values[key] !== 0 ? 'shift-variance' : undefined}>{bdt(values[key])}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Shifts({ canSupervise }) {
  const dates = useDates(today());
  const current = useData('/shift');
  const history = useData('/shifts' + dates.query);
  const [count, setCount] = useState({ cash: '', bank: '', mobile: '', note: '' });
  const [closed, setClosed] = useState(null);
  const edit = (key, value) => setCount((state) => ({ ...state, [key]: value }));
  const action = useAction((result) => {
    setClosed(result.difference ? result : null);
    setCount({ cash: '', bank: '', mobile: '', note: '' });
    current.reload();
    history.reload();
  });
  const shift = current.data;
  const closedShifts = (history.data || []).filter((row) => row.closed_at);
  const totals = Object.fromEntries(
    wallets.map(({ key }) => [
      key,
      closedShifts.reduce((sum, row) => sum + difference(row, key), 0),
    ]),
  );
  return (
    <>
      <PageHeading title="Cashier shifts" />
      {canSupervise && <CashierRoster />}
      <Card
        className="shift-panel"
        title={shift ? 'Open shift' : 'Start a shift'}
        subtitle={
          shift
            ? 'Enter the actual amounts before closing.'
            : 'Enter the cash currently in the drawer.'
        }
      >
        <DataState state={current}>
          <form
            className="shift-form"
            onSubmit={(event) => {
              event.preventDefault();
              action.run(
                () =>
                  api(shift ? '/shift/close' : '/shift/open', {
                    method: 'POST',
                    body: shift ? count : { cash: count.cash },
                  }),
                shift ? 'Shift closed' : 'Shift opened',
              );
            }}
          >
            {shift ? (
              <>
                <div className="shift-counts">
                  {wallets.map(({ key, label }) => (
                    <div className="shift-wallet" key={key}>
                      <div className="shift-expected">
                        <span>Expected {label.toLowerCase()}</span>
                        <strong>{bdt(shift.expected[key])}</strong>
                      </div>
                      <Field label={'Counted ' + label.toLowerCase() + ' (BDT)'}>
                        <Input
                          type="number"
                          step=".01"
                          min={key === 'cash' ? '0' : undefined}
                          value={count[key]}
                          placeholder="0.00"
                          onChange={(value) => edit(key, value)}
                          required
                        />
                      </Field>
                    </div>
                  ))}
                </div>
                <div className="shift-form-actions closing">
                  <Field label="Closing note (optional)">
                    <Input value={count.note} onChange={(value) => edit('note', value)} />
                  </Field>
                  <Button type="submit" disabled={action.busy || current.loading}>
                    {action.busy ? 'Closing…' : 'Close shift'}
                  </Button>
                </div>
              </>
            ) : (
              <div className="shift-form-actions">
                <Field label="Opening cash (BDT)">
                  <Input
                    type="number"
                    step=".01"
                    min="0"
                    value={count.cash}
                    placeholder="0.00"
                    onChange={(value) => edit('cash', value)}
                    required
                  />
                </Field>
                <Button type="submit" disabled={action.busy || current.loading}>
                  {action.busy ? 'Opening…' : 'Open shift'}
                </Button>
              </div>
            )}
            <Notice error={action.error} success={action.success} />
          </form>
        </DataState>
      </Card>
      {closed && (
        <Card title="Closing differences" className="shift-panel shift-result">
          <Table
            keyField="wallet"
            rows={wallets.map(({ key, label }) => ({
              wallet: label,
              expected: closed.expected[key],
              counted: closed.counted[key],
              difference: closed.difference[key],
            }))}
            columns={[
              { label: 'Wallet', field: 'wallet' },
              { label: 'Expected', right: true, render: (row) => bdt(row.expected) },
              { label: 'Counted', right: true, render: (row) => bdt(row.counted) },
              {
                label: 'Difference',
                right: true,
                render: (row) => (
                  <span className={row.difference !== 0 ? 'shift-variance' : undefined}>
                    {bdt(row.difference)}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      )}
      <Card
        title="Daily closing history"
        className="shift-panel shift-history"
        actions={<DateFilter {...dates} />}
      >
        <DataState state={history}>
          {closedShifts.length > 0 && (
            <div className="shift-history-summary">
              <div>
                <strong>Net differences</strong>
                <small>
                  {closedShifts.length} closed {closedShifts.length === 1 ? 'shift' : 'shifts'}
                </small>
              </div>
              <Differences values={totals} />
            </div>
          )}
          {history.data?.length ? (
            <Table
              rows={history.data}
              columns={[
                {
                  label: 'Shift',
                  render: (row) => (
                    <div className="shift-history-details">
                      <strong>{row.operator}</strong>
                      <small>Opened {date(row.opened_at)}</small>
                      {row.closed_at ? (
                        <small>Closed {date(row.closed_at)}</small>
                      ) : (
                        <Badge tone="green">Open</Badge>
                      )}
                      {row.closing_note && (
                        <span className="shift-history-note">{row.closing_note}</span>
                      )}
                    </div>
                  ),
                },
                {
                  label: 'Closing differences',
                  render: (row) =>
                    row.closed_at ? (
                      <Differences
                        values={Object.fromEntries(
                          wallets.map(({ key }) => [key, difference(row, key)]),
                        )}
                      />
                    ) : (
                      <span className="shift-history-note">Pending close</span>
                    ),
                },
              ]}
            />
          ) : (
            <p className="shift-history-empty">No shifts in this date range.</p>
          )}
        </DataState>
      </Card>
    </>
  );
}

function CashierRoster() {
  const state = useData('/branch-cashiers');
  return (
    <Card title="Branch cashiers">
      <DataState state={state}>
        <Table
          rows={state.data || []}
          empty="No cashiers assigned to this branch"
          columns={[
            { label: 'Cashier', field: 'name' },
            {
              label: 'Account',
              render: (row) => <Badge>{row.active ? 'Active' : 'Inactive'}</Badge>,
            },
            {
              label: 'Current shift',
              render: (row) => (row.opened_at ? 'Opened ' + date(row.opened_at) : 'No open shift'),
            },
          ]}
        />
      </DataState>
    </Card>
  );
}
