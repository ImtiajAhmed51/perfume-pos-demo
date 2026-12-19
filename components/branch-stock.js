'use client';
import { useState } from 'react';
import {
  api,
  useAction,
  useData,
  Modal,
  DataState,
  Table,
  Field,
  Input,
  FormFooter,
  Notice,
  qty,
} from './ui';

export default function BranchStock({ product, close, changeThreshold }) {
  const state = useData('/products/' + product.id + '/branch-stock');
  const [threshold, setThreshold] = useState(String(product.branch_low_stock ?? ''));
  const action = useAction(() => {
    changeThreshold?.();
    close();
  });
  return (
    <Modal title="Stock by branch" subtitle={product.name} onClose={close}>
      <DataState state={state}>
        <Table
          keyField="branch_id"
          rows={state.data || []}
          columns={[
            {
              label: 'Branch',
              render: (item) =>
                item.branch_id === product.branch_id ? item.name + ' (current)' : item.name,
            },
            {
              label: 'Sellable stock',
              right: true,
              render: (item) => qty(item.available) + (product.kind === 'ML' ? ' mL' : ' pcs'),
            },
          ]}
        />
      </DataState>
      {changeThreshold && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            action.run(() =>
              api('/products/' + product.id + '/branch-threshold', {
                method: 'PUT',
                body: { low_stock: threshold === '' ? null : Number(threshold) },
              }),
            );
          }}
        >
          <Field
            label="Low-stock alert for current branch"
            hint={
              'Leave blank to use the product default of ' + qty(product.default_low_stock) + '.'
            }
          >
            <Input
              type="number"
              min="0"
              max="100000000"
              step="1"
              value={threshold}
              onChange={setThreshold}
            />
          </Field>
          <Notice error={action.error} />
          <FormFooter onClose={close} busy={action.busy} label="Save threshold" />
        </form>
      )}
    </Modal>
  );
}
