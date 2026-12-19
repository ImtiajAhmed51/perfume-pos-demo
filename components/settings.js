'use client';
import { useState } from 'react';
import { Plus, Lock, UserRound } from 'lucide-react';
import {
  api,
  useData,
  DataState,
  PageHeading,
  Card,
  Table,
  Button,
  Select,
  Field,
  Input,
  Modal,
  FormFooter,
  Notice,
  useAction,
  Badge,
  date,
} from './ui';

const roles = [
  { value: 'cashier', label: 'Cashier' },
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Administrator' },
];
const roleLabel = (role) => roles.find((entry) => entry.value === role)?.label ?? role;

export function Settings({ user, onStoreNameChange }) {
  const [pw, setPw] = useState(false);
  return (
    <>
      <PageHeading title="Settings" />
      <div
        className={user.role === 'admin' ? 'settings-grid' : 'settings-grid settings-grid-profile'}
      >
        <Card
          title="My profile"
          className="settings-card"
          actions={
            <Button variant="secondary" onClick={() => setPw(true)}>
              <Lock size={16} /> Change password
            </Button>
          }
        >
          <div className="settings-body">
            <div className="settings-profile">
              <span className="settings-profile-icon">
                <UserRound size={21} aria-hidden="true" />
              </span>
              <div>
                <strong>{user.name}</strong>
                <p className="settings-meta">{user.email}</p>
                <Badge>{roleLabel(user.role)}</Badge>
              </div>
            </div>
          </div>
        </Card>
        {user.role === 'admin' && <StoreProfile onStoreNameChange={onStoreNameChange} />}
      </div>
      {user.role === 'admin' && <Users current={user} />}
      {pw && <PasswordForm close={() => setPw(false)} />}
    </>
  );
}
function Users({ current }) {
  const state = useData('/users'),
    [open, setOpen] = useState(false),
    [changingRole, setChangingRole] = useState(null),
    action = useAction(() => state.reload());
  return (
    <>
      <Card
        title="Store operators"
        className="settings-card settings-operators"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={16} /> Add user
          </Button>
        }
      >
        <Notice error={action.error} />
        <DataState state={state}>
          <Table
            rows={state.data}
            columns={[
              {
                label: 'Operator',
                render: (u) => (
                  <>
                    <strong>{u.name}</strong>
                    <small className="settings-meta">{u.email}</small>
                    <small className="settings-meta">Joined {date(u.created_at)}</small>
                  </>
                ),
              },
              {
                label: 'Access',
                render: (u) => (
                  <div className="settings-access">
                    <span>{roleLabel(u.role)}</span>
                    <Badge tone={u.active ? 'green' : 'neutral'}>
                      {u.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                ),
              },
              {
                label: 'Actions',
                right: true,
                render: (u) =>
                  u.id !== current.id ? (
                    <div className="settings-access">
                      {u.role !== 'admin' && (
                        <Button
                          variant="secondary"
                          aria-label={'Change role for ' + u.name}
                          onClick={() => setChangingRole(u)}
                        >
                          Change role
                        </Button>
                      )}
                      <Button
                        variant={u.active ? 'danger' : 'secondary'}
                        aria-label={(u.active ? 'Deactivate ' : 'Activate ') + u.name}
                        disabled={action.busy}
                        onClick={() => {
                          if (confirm((u.active ? 'Deactivate ' : 'Activate ') + u.name + '?'))
                            action.run(() =>
                              api('/users/' + u.id + '/status', {
                                method: 'PUT',
                                body: { active: !u.active },
                              }),
                            );
                        }}
                      >
                        {u.active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  ) : (
                    <span className="muted">Current user</span>
                  ),
              },
            ]}
          />
        </DataState>
      </Card>
      {open && (
        <UserForm
          close={() => setOpen(false)}
          done={() => {
            state.reload();
            setOpen(false);
          }}
        />
      )}
      {changingRole && (
        <RoleForm
          user={changingRole}
          close={() => setChangingRole(null)}
          saved={() => {
            setChangingRole(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
function RoleForm({ user, close, saved }) {
  const [role, setRole] = useState(user.role);
  const action = useAction(saved);
  return (
    <Modal title="Change staff role" subtitle={user.name} onClose={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(() =>
            api('/users/' + user.id + '/role', {
              method: 'PUT',
              body: { role },
            }),
          );
        }}
      >
        <Field label="Role" hint="Updated permissions apply when the demo workspace is reopened.">
          <Select
            aria-label="Role"
            options={roles.filter(({ value }) => value !== 'admin')}
            value={role}
            onChange={setRole}
          />
        </Field>
        <Notice error={action.error} />
        <FormFooter
          busy={action.busy}
          disabled={role === user.role}
          onClose={close}
          label="Save role"
        />
      </form>
    </Modal>
  );
}
function UserForm({ close, done }) {
  const [f, setF] = useState({
      name: '',
      email: '',
      password: '',
      role: 'cashier',
    }),
    set = (k, v) => setF((o) => ({ ...o, [k]: v })),
    a = useAction(done);
  return (
    <Modal title="Add store user" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => api('/users', { method: 'POST', body: f }));
        }}
      >
        <Notice error={a.error} />
        <Field label="Name">
          <Input value={f.name} onChange={(v) => set('name', v)} required />
        </Field>
        <Field label="Email">
          <Input type="email" value={f.email} onChange={(v) => set('email', v)} required />
        </Field>
        <Field label="Password" hint="Use a demo password of at least 12 characters">
          <Input
            type="password"
            autoComplete="new-password"
            value={f.password}
            onChange={(v) => set('password', v)}
            required
            minLength={12}
          />
        </Field>
        <Field label="Role">
          <Select
            aria-label="Role"
            value={f.role}
            onChange={(v) => set('role', v)}
            options={roles}
          />
        </Field>
        <FormFooter busy={a.busy} onClose={close} label="Create user" />
      </form>
    </Modal>
  );
}
function PasswordForm({ close }) {
  const [current, setCurrent] = useState(''),
    [next, setNext] = useState(''),
    a = useAction(() => {
      setCurrent('');
      setNext('');
    });
  return (
    <Modal title="Change password" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(
            () => api('/password', { method: 'POST', body: { current, next } }),
            'Demo password updated on this browser.',
          );
        }}
      >
        <Notice error={a.error} success={a.success} />
        <Field label="Current password">
          <Input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={setCurrent}
            required
          />
        </Field>
        <Field label="New password" hint="Minimum 12 characters">
          <Input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={setNext}
            minLength={12}
            required
          />
        </Field>
        <FormFooter busy={a.busy} onClose={close} />
      </form>
    </Modal>
  );
}
function StoreProfile({ onStoreNameChange }) {
  const state = useData('/store'),
    [editing, setEditing] = useState(false);
  return (
    <Card
      title="Store & receipt"
      className="settings-card"
      actions={
        <Button variant="secondary" disabled={!state.data} onClick={() => setEditing(true)}>
          Edit store details
        </Button>
      }
    >
      <DataState state={state}>
        {state.data && (
          <div className="settings-body">
            <div className="settings-store">
              <div>
                <strong>{state.data.name}</strong>
                <p className="settings-meta">{state.data.address || 'No address set'}</p>
                <p className="settings-meta">{state.data.phone || 'No phone set'}</p>
              </div>
              <dl className="settings-receipt">
                <div>
                  <dt>Receipt format</dt>
                  <dd>
                    {state.data.receipt_language === 'bn' ? 'বাংলা' : 'English'} ·{' '}
                    {state.data.receipt_width} mm
                  </dd>
                </div>
                {state.data.receipt_note && (
                  <div>
                    <dt>Receipt footer</dt>
                    <dd>{state.data.receipt_note}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        )}
      </DataState>
      {editing && state.data && (
        <StoreForm
          data={state.data}
          close={() => setEditing(false)}
          done={(name) => {
            onStoreNameChange(name);
            setEditing(false);
            state.reload();
          }}
        />
      )}
    </Card>
  );
}
function StoreForm({ data, close, done }) {
  const [f, setF] = useState(data),
    set = (k, v) => setF((o) => ({ ...o, [k]: v })),
    a = useAction(() => done(f.name.trim()));
  return (
    <Modal title="Store details" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(() => api('/store', { method: 'PUT', body: f }));
        }}
      >
        <Notice error={a.error} />
        {[
          ['name', 'Store name'],
          ['address', 'Address'],
          ['phone', 'Phone'],
          ['receipt_note', 'Receipt footer'],
        ].map(([k, l]) => (
          <Field key={k} label={l}>
            <Input
              type={k === 'phone' ? 'tel' : 'text'}
              value={f[k]}
              onChange={(v) => set(k, v)}
              required={k === 'name'}
            />
          </Field>
        ))}
        <div className="form-grid">
          <Field label="Receipt language">
            <Select
              aria-label="Receipt language"
              value={f.receipt_language}
              onChange={(value) => set('receipt_language', value)}
              options={[
                { value: 'en', label: 'English' },
                { value: 'bn', label: 'বাংলা' },
              ]}
            />
          </Field>
          <Field label="Receipt paper">
            <Select
              aria-label="Receipt paper"
              value={f.receipt_width}
              onChange={(value) => set('receipt_width', value)}
              options={[
                { value: '58', label: '58 mm' },
                { value: '80', label: '80 mm' },
              ]}
            />
          </Field>
        </div>
        <FormFooter busy={a.busy} onClose={close} />
      </form>
    </Modal>
  );
}
