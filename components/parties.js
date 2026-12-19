'use client';
import { useState } from 'react';
import { Plus, Edit3 } from 'lucide-react';
import {
  api,
  useData,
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
  bdt,
  Badge,
} from './ui';
export default function Parties({ type, user }) {
  const state = useData('/parties'),
    [search, setSearch] = useState(''),
    [editing, setEditing] = useState(null);
  const query = search.trim().toLowerCase();
  const all = (state.data || []).filter((p) => p.type === type),
    filtered = all.filter((p) =>
      [p.name, p.phone, p.address].join(' ').toLowerCase().includes(query),
    ),
    label = type === 'supplier' ? 'Supplier' : 'Customer';
  return (
    <>
      <PageHeading
        title={label + 's'}
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus size={17} /> Add {type}
          </Button>
        }
      />
      {state.data && (
        <dl className="summary-strip">
          <div>
            <dt>Total {type}s</dt>
            <dd>{all.length}</dd>
          </div>
          <div>
            <dt>{type === 'supplier' ? 'Total payable' : 'Total receivable'}</dt>
            <dd>{bdt(all.reduce((sum, p) => sum + Number(p.due), 0))}</dd>
          </div>
        </dl>
      )}
      <Card
        className="party-directory"
        title={label + ' directory'}
        actions={
          all.length > 0 && (
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, phone or address"
            />
          )
        }
      >
        <DataState state={state}>
          {filtered.length ? (
            <Table
              rows={filtered}
              columns={[
                {
                  label: 'Contact',
                  render: (p) => (
                    <div className="directory-contact">
                      <div className="directory-contact-name">
                        <strong>{p.name}</strong>
                        <Badge tone={p.active ? 'green' : 'neutral'}>
                          {p.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      {p.phone && <span>{p.phone}</span>}
                      {p.address && <span>{p.address}</span>}
                    </div>
                  ),
                },
                {
                  label: 'Balance due',
                  right: true,
                  render: (p) =>
                    p.due > 0 ? (
                      <strong className="directory-due">{bdt(p.due)}</strong>
                    ) : (
                      <span className="muted">{bdt(p.due)}</span>
                    ),
                },
                ...(user.role !== 'cashier'
                  ? [
                      {
                        label: 'Actions',
                        className: 'directory-action',
                        render: (p) => (
                          <button
                            className="icon-btn directory-edit"
                            type="button"
                            aria-label={'Edit ' + p.name}
                            onClick={() => setEditing(p)}
                          >
                            <Edit3 size={15} aria-hidden="true" /> <span>Edit</span>
                          </button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          ) : (
            <div className="stock-list-empty">
              <strong>{query ? 'No matching ' + type + 's' : 'No ' + type + 's yet'}</strong>
              <p>
                {query
                  ? 'Try a different name, phone number or address.'
                  : type === 'supplier'
                    ? 'Add a supplier to link purchases and track what you owe.'
                    : 'Add a customer to save their contact details and track credit sales.'}
              </p>
            </div>
          )}
        </DataState>
      </Card>
      {editing && (
        <PartyForm
          data={editing}
          canChangeStatus={user.role === 'admin'}
          type={type}
          close={() => setEditing(null)}
          done={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
export function PartyForm({ data, type, close, done, canChangeStatus = false }) {
  const [f, setF] = useState({
      name: '',
      phone: '',
      address: '',
      ...data,
      active: data.id ? !!data.active : true,
    }),
    set = (k, v) => setF((o) => ({ ...o, [k]: v })),
    action = useAction(done);
  return (
    <Modal title={(data.id ? 'Edit ' : 'Add ') + type} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(() =>
            api('/parties' + (data.id ? '/' + data.id : ''), {
              method: data.id ? 'PUT' : 'POST',
              body: { ...f, type },
            }),
          );
        }}
      >
        <Notice error={action.error} />
        <Field label="Name">
          <Input value={f.name} onChange={(v) => set('name', v)} required />
        </Field>
        <Field label="Phone number">
          <Input type="tel" autoComplete="tel" value={f.phone} onChange={(v) => set('phone', v)} />
        </Field>
        <Field label="Address">
          <textarea value={f.address} onChange={(e) => set('address', e.target.value)} rows={3} />
        </Field>
        {data.id && canChangeStatus && (
          <Field label="Status">
            <Select
              aria-label="Status"
              value={f.active ? 'Active' : 'Inactive'}
              onChange={(v) => set('active', v === 'Active')}
              options={['Active', 'Inactive']}
            />
          </Field>
        )}
        <FormFooter busy={action.busy} onClose={close} />
      </form>
    </Modal>
  );
}
