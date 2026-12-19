'use client';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  api,
  useData,
  useAction,
  PageHeading,
  Card,
  DataState,
  Table,
  Button,
  Field,
  Input,
  Select,
  Modal,
  FormFooter,
  Notice,
  Badge,
  date,
  opts,
  qty,
} from './ui';

export default function Transfers({ branch }) {
  const state = useData('/transfers'),
    destinations = useData('/transfer-destinations'),
    requests = useData('/transfer-requests'),
    [showForm, setShowForm] = useState(false),
    [details, setDetails] = useState(null);
  const choices = (destinations.data || []).filter((item) => item.id !== branch?.id);
  return (
    <>
      <PageHeading
        title="Stock transfers"
        actions={
          choices.length > 0 && (
            <>
              <Button variant="secondary" onClick={() => setShowForm('request')}>
                Request stock
              </Button>
              <Button onClick={() => setShowForm('dispatch')}>
                <Plus size={16} /> New transfer
              </Button>
            </>
          )
        }
      />
      <Card title="Transfer history">
        <DataState state={state}>
          <Table
            rows={state.data || []}
            empty={
              choices.length
                ? 'No stock transfers for this branch'
                : 'Add a second branch to transfer stock'
            }
            columns={[
              {
                label: 'Transfer',
                render: (item) => (
                  <>
                    <strong>#{item.id}</strong>
                    <small className="settings-meta">{date(item.dispatched_at)}</small>
                  </>
                ),
              },
              { label: 'From', render: (item) => item.source },
              { label: 'To', render: (item) => item.destination },
              {
                label: 'Status',
                render: (item) => (
                  <Badge>{item.status === 'RECEIVED' ? 'Received' : 'In transit'}</Badge>
                ),
              },
              {
                label: 'Action',
                right: true,
                render: (item) => (
                  <Button variant="secondary" onClick={() => setDetails(item.id)}>
                    View transfer
                  </Button>
                ),
              },
            ]}
          />
        </DataState>
      </Card>
      <TransferRequests
        branch={branch}
        state={requests}
        onTransfer={setDetails}
        changed={() => {
          requests.reload();
          state.reload();
        }}
      />
      {showForm && (
        <Dispatch
          branch={branch}
          requesting={showForm === 'request'}
          destinations={choices}
          close={() => setShowForm(false)}
          saved={() => {
            setShowForm(false);
            state.reload();
            requests.reload();
          }}
        />
      )}
      {details && (
        <TransferDetails
          id={details}
          branch={branch}
          close={() => setDetails(null)}
          changed={state.reload}
        />
      )}
    </>
  );
}

function Dispatch({ branch, destinations, requesting, close, saved }) {
  const products = useData('/products');
  const [destination, setDestination] = useState(''),
    [note, setNote] = useState(''),
    [lines, setLines] = useState([{ product_id: '', qty: '1', key: 0 }]),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const available = opts(
    (products.data || [])
      .filter((p) => p.kind !== 'VARIANT' && (requesting || p.stock > 0))
      .map((p) => ({
        ...p,
        name: requesting
          ? p.name
          : p.name + ' · ' + qty(p.stock) + (p.kind === 'ML' ? ' mL' : ' pcs'),
      })),
  );
  const action = useAction(saved);
  const updateLine = (key, change) => {
    setRequestId(crypto.randomUUID());
    setLines((old) => old.map((line) => (line.key === key ? { ...line, ...change } : line)));
  };
  const title = requesting ? 'Request stock' : 'Dispatch stock';
  const branchLabel = requesting ? 'Source branch' : 'Destination';
  return (
    <Modal
      title={title}
      subtitle={(requesting ? 'Deliver to ' : 'From ') + branch.name}
      onClose={close}
      large
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(() =>
            api(requesting ? '/transfer-requests' : '/transfers', {
              method: 'POST',
              body: {
                request_id: requestId,
                [requesting ? 'source_id' : 'destination_id']: destination,
                note,
                lines: lines.map(({ product_id, qty }) => ({ product_id, qty })),
              },
            }),
          );
        }}
      >
        <Field label={branchLabel}>
          <Select
            required
            aria-label={branchLabel}
            value={destination}
            onChange={(value) => {
              setDestination(value);
              setRequestId(crypto.randomUUID());
            }}
            options={opts(destinations)}
            placeholder="Choose a branch"
          />
        </Field>
        <DataState state={products}>
          {lines.map((line) => (
            <div className="transfer-line" key={line.key}>
              <Field label="Product">
                <Select
                  required
                  aria-label="Product"
                  options={available.filter(
                    (item) =>
                      !lines.some(
                        (other) =>
                          other.key !== line.key && String(item.value) === other.product_id,
                      ),
                  )}
                  value={line.product_id}
                  onChange={(value) => updateLine(line.key, { product_id: value })}
                  placeholder="Select stock"
                />
              </Field>
              <Field label="Quantity">
                <Input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={line.qty}
                  onChange={(value) => updateLine(line.key, { qty: value })}
                />
              </Field>
              <Button
                type="button"
                variant="secondary"
                aria-label="Remove line"
                disabled={lines.length === 1}
                onClick={() => {
                  setLines(lines.filter((item) => line.key !== item.key));
                  setRequestId(crypto.randomUUID());
                }}
              >
                <X size={16} />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={lines.length >= Math.min(100, available.length)}
            onClick={() => {
              setLines([...lines, { product_id: '', qty: '1', key: crypto.randomUUID() }]);
              setRequestId(crypto.randomUUID());
            }}
          >
            Add product
          </Button>
        </DataState>
        <Field label="Note (optional)">
          <Input
            value={note}
            maxLength={255}
            onChange={(value) => {
              setNote(value);
              setRequestId(crypto.randomUUID());
            }}
          />
        </Field>
        <Notice error={action.error} />
        <FormFooter
          onClose={close}
          busy={action.busy}
          disabled={!destination || lines.some((line) => !line.product_id)}
          label={title}
        />
      </form>
    </Modal>
  );
}

function TransferRequests({ branch, state, onTransfer, changed }) {
  const products = useData('/products');
  const action = useAction(changed);
  const catalogue = new Map((products.data || []).map((product) => [product.id, product]));
  return (
    <Card title="Transfer requests">
      <Notice error={action.error} />
      <DataState state={state}>
        <Table
          rows={state.data || []}
          empty="No stock requests for this branch"
          columns={[
            { label: 'Route', render: (item) => item.source + ' → ' + item.destination },
            {
              label: 'Requested items',
              render: (item) => (
                <>
                  {item.items.map(({ product_id, qty: amount }) => {
                    const product = catalogue.get(product_id);
                    return (
                      <div key={product_id}>
                        {product?.name ?? '#' + product_id} · {qty(amount)}{' '}
                        {product?.kind === 'ML' ? 'mL' : 'pcs'}
                      </div>
                    );
                  })}
                  {item.note && <small className="settings-meta">{item.note}</small>}
                </>
              ),
            },
            {
              label: 'Status',
              render: (item) => <Badge>{item.transfer_id ? 'Dispatched' : 'Requested'}</Badge>,
            },
            {
              label: 'Action',
              right: true,
              render: (item) =>
                item.transfer_id ? (
                  <Button variant="secondary" onClick={() => onTransfer(item.transfer_id)}>
                    View linked transfer
                  </Button>
                ) : item.source_id === branch.id ? (
                  <Button
                    disabled={action.busy}
                    onClick={() =>
                      action.run(() =>
                        api('/transfer-requests/' + item.id + '/dispatch', { method: 'POST' }),
                      )
                    }
                  >
                    Dispatch request #{item.id}
                  </Button>
                ) : (
                  'Awaiting source branch'
                ),
            },
          ]}
        />
      </DataState>
    </Card>
  );
}

function TransferDetails({ branch, id, close, changed }) {
  const state = useData('/transfers/' + id),
    action = useAction(() => {
      state.reload();
      changed();
    });
  const transfer = state.data;
  return (
    <Modal
      title={'Transfer #' + id}
      subtitle={transfer && transfer.source + ' → ' + transfer.destination}
      onClose={close}
    >
      <DataState state={state}>
        {transfer && (
          <>
            <Table
              rows={transfer.lines}
              keyField="product_id"
              columns={[
                { label: 'Product', render: (item) => item.name },
                {
                  label: 'Quantity',
                  right: true,
                  render: (item) => qty(item.qty) + (item.kind === 'ML' ? ' mL' : ' pcs'),
                },
              ]}
            />
            {transfer.note && <p>{transfer.note}</p>}
            {transfer.received_at && <p>Received {date(transfer.received_at)}</p>}
            {transfer.status === 'IN_TRANSIT' && transfer.destination_id === branch.id && (
              <Button
                disabled={action.busy}
                onClick={() =>
                  action.run(() => api('/transfers/' + id + '/receive', { method: 'POST' }))
                }
              >
                Receive stock
              </Button>
            )}
          </>
        )}
      </DataState>
      <Notice error={action.error} success={action.success} />
    </Modal>
  );
}
