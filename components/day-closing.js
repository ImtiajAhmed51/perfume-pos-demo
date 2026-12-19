'use client';
import { useState } from 'react';
import {
  api,
  bdt,
  Button,
  Card,
  DataState,
  date,
  Field,
  Input,
  Notice,
  PageHeading,
  today,
  useAction,
  useData,
} from './ui';

export default function DayClosing() {
  const [day, setDay] = useState(today());
  const state = useData('/day-closing/' + (day || today()));
  return (
    <>
      <PageHeading title="Day closing" />
      <Card
        title="Cash reconciliation"
        subtitle="Compare the cash counted with the opening cash and cash movements for this branch."
      >
        <div className="toolbar">
          <Field label="Business date">
            <Input type="date" max={today()} value={day} onChange={setDay} />
          </Field>
        </div>
        {day && (
          <DataState state={state}>
            {state.data && <ClosingDetails key={day} status={state.data} refresh={state.reload} />}
          </DataState>
        )}
      </Card>
    </>
  );
}

function ClosingDetails({ status, refresh }) {
  const [opening, setOpening] = useState(''),
    [counted, setCounted] = useState(''),
    [note, setNote] = useState('');
  const action = useAction(refresh);
  const closing = status.closing;
  const cash = closing?.cash_movement ?? status.cash_movement;
  const expected = cash + (closing?.opening_cash ?? Math.round(Number(opening) * 100));
  const difference = (closing?.counted_cash ?? Math.round(Number(counted) * 100)) - expected;
  return (
    <form
      className="shift-form"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(
          () =>
            api('/day-closing/' + status.day, {
              method: 'POST',
              body: { opening_cash: opening, counted_cash: counted, note },
            }),
          'Day closed',
        );
      }}
    >
      <dl className="shift-differences">
        {closing && (
          <div>
            <dt>Opening cash</dt>
            <dd>{bdt(closing.opening_cash)}</dd>
          </div>
        )}
        <div>
          <dt>Cash movements</dt>
          <dd>{bdt(cash)}</dd>
        </div>
        <div>
          <dt>Expected cash</dt>
          <dd>{bdt(expected)}</dd>
        </div>
        {closing && (
          <div>
            <dt>Counted cash</dt>
            <dd>{bdt(closing.counted_cash)}</dd>
          </div>
        )}
        {(closing || (opening !== '' && counted !== '')) && (
          <div>
            <dt>Difference</dt>
            <dd>{bdt(difference)}</dd>
          </div>
        )}
      </dl>
      {closing ? (
        <>
          <p>
            Closed by {closing.operator} · {date(closing.closed_at)}
          </p>
          {closing.note && <p>{closing.note}</p>}
          {status.cash_movement !== cash && (
            <p>Net cash posted after closing {bdt(status.cash_movement - cash)}</p>
          )}
        </>
      ) : (
        <>
          {status.open_shifts > 0 && (
            <p>
              Close {status.open_shifts} open cashier{' '}
              {status.open_shifts === 1 ? 'shift' : 'shifts'} before closing the day.
            </p>
          )}
          <div className="form-grid">
            <Field label="Opening cash (BDT)">
              <Input
                required
                type="number"
                min="0"
                step=".01"
                value={opening}
                onChange={setOpening}
              />
            </Field>
            <Field label="Counted cash (BDT)">
              <Input
                required
                type="number"
                min="0"
                step=".01"
                value={counted}
                onChange={setCounted}
              />
            </Field>
            <Field label="Note (optional)">
              <Input value={note} maxLength={255} onChange={setNote} />
            </Field>
          </div>
          <Button type="submit" disabled={action.busy || status.open_shifts > 0}>
            Close day
          </Button>
        </>
      )}
      <Notice error={action.error} success={action.success} />
    </form>
  );
}
