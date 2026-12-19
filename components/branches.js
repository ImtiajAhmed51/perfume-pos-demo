'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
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
} from './ui';

const kinds = [
  { value: 'SHOP', label: 'Shop' },
  { value: 'WAREHOUSE', label: 'Warehouse' },
  { value: 'ONLINE', label: 'Online stock location' },
];

export default function Branches({ onChange }) {
  const state = useData('/branches'),
    users = useData('/users'),
    assignments = useData('/branch-assignments'),
    [editor, setEditor] = useState(null);
  const list = state.data || [];
  const assigned = (id) =>
    (assignments.data || []).filter((item) => item.user_id === id).map((item) => item.branch_id);

  return (
    <>
      <PageHeading
        title="Branches"
        actions={
          <Button onClick={() => setEditor({ code: '', name: '', kind: 'SHOP' })}>
            <Plus size={16} /> Add branch
          </Button>
        }
      />
      <Card title="Stock locations">
        <DataState state={state}>
          <Table
            rows={list}
            columns={[
              { label: 'Name', render: (item) => <strong>{item.name}</strong> },
              { label: 'Code', render: (item) => item.code },
              {
                label: 'Type',
                render: (item) => kinds.find(({ value }) => value === item.kind)?.label,
              },
              { label: 'Cashier discount', render: (item) => item.cashier_discount_pct + '%' },
              {
                label: 'Action',
                right: true,
                render: (item) => (
                  <Button variant="secondary" onClick={() => setEditor(item)}>
                    Edit
                  </Button>
                ),
              },
            ]}
          />
        </DataState>
      </Card>
      <Card title="Staff access">
        <DataState state={assignments}>
          <DataState state={users}>
            <Table
              rows={users.data?.filter((user) => user.active && user.role !== 'admin') || []}
              empty="No managers or cashiers"
              columns={[
                { label: 'Operator', render: (user) => <strong>{user.name}</strong> },
                { label: 'Role', render: (user) => user.role },
                {
                  label: 'Branches',
                  render: (user) => {
                    const ids = assigned(user.id);
                    return list
                      .filter((item) => (ids.length ? ids : [1]).includes(item.id))
                      .map((item) => item.name)
                      .join(', ');
                  },
                },
                {
                  label: 'Action',
                  right: true,
                  render: (user) => (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setEditor({ user, ids: assigned(user.id).length ? assigned(user.id) : [1] })
                      }
                    >
                      Manage access
                    </Button>
                  ),
                },
              ]}
            />
          </DataState>
        </DataState>
      </Card>
      {editor && (
        <BranchEditor
          editor={editor}
          branches={list}
          close={() => setEditor(null)}
          refresh={async () => {
            if (editor.user) assignments.reload();
            else {
              state.reload();
              await onChange();
            }
            setEditor(null);
          }}
        />
      )}
    </>
  );
}

function BranchEditor({ editor, branches, close, refresh }) {
  const [form, setForm] = useState(editor);
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const action = useAction(refresh);
  return (
    <Modal
      title={
        editor.user
          ? 'Branch access for ' + editor.user.name
          : editor.id
            ? 'Edit branch'
            : 'Add branch'
      }
      onClose={close}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(() =>
            editor.user
              ? api('/branch-assignments/' + editor.user.id, {
                  method: 'PUT',
                  body: { branches: form.ids },
                })
              : api('/branches' + (editor.id ? '/' + editor.id : ''), {
                  method: editor.id ? 'PUT' : 'POST',
                  body: form,
                }),
          );
        }}
      >
        <div className="form-grid">
          {editor.user ? (
            branches.map((branch) => (
              <label key={branch.id}>
                <input
                  type="checkbox"
                  checked={form.ids.includes(branch.id)}
                  onChange={(event) =>
                    update(
                      'ids',
                      event.target.checked
                        ? [...form.ids, branch.id]
                        : form.ids.filter((id) => id !== branch.id),
                    )
                  }
                />{' '}
                {branch.name}
              </label>
            ))
          ) : (
            <>
              <Field label="Branch name">
                <Input
                  value={form.name}
                  onChange={(value) => update('name', value)}
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Branch code">
                <Input
                  value={form.code}
                  onChange={(value) => update('code', value)}
                  required
                  maxLength={30}
                  pattern="[A-Za-z0-9_\-]+"
                />
              </Field>
              <Field
                label="Cashier discount limit (%)"
                hint="Larger discounts require manager approval."
              >
                <Input
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="1"
                  value={form.cashier_discount_pct ?? 0}
                  onChange={(value) => update('cashier_discount_pct', value)}
                />
              </Field>
              <Field label="Type">
                <Select
                  value={form.kind}
                  onChange={(value) => update('kind', value)}
                  options={kinds}
                />
              </Field>
            </>
          )}
        </div>
        <Notice error={action.error} />
        <FormFooter
          onClose={close}
          busy={action.busy}
          disabled={form.ids?.length === 0}
          label="Save"
        />
      </form>
    </Modal>
  );
}
