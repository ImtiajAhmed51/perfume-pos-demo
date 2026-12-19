'use client';

import { Card, DataState, PageHeading, Table, date, useData } from './ui';

const actions = {
  BRANCH_CREATED: 'Branch created',
  BRANCH_UPDATED: 'Branch updated',
  BRANCH_ACCESS_CHANGED: 'Branch access updated',
  USER_CREATED: 'Operator added',
  USER_STATUS_CHANGED: 'Operator status updated',
  USER_ROLE_CHANGED: 'Operator role changed',
};

export default function AuditLog() {
  const state = useData('/audit-log');
  return (
    <>
      <PageHeading title="Audit log" />
      <Card title="Recent administrative changes">
        <DataState state={state}>
          <Table
            rows={state.data || []}
            empty="No recorded changes"
            columns={[
              { label: 'Time', render: (event) => date(event.created_at) },
              { label: 'Operator', field: 'actor' },
              { label: 'Action', render: (event) => actions[event.action] ?? event.action },
              { label: 'Record ID', field: 'target_id', right: true },
            ]}
          />
        </DataState>
      </Card>
    </>
  );
}
