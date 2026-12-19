'use client';
import { Download } from 'lucide-react';
import {
  Button,
  bdt,
  Card,
  DateFilter,
  DataState,
  PageHeading,
  qty,
  Table,
  useData,
  useDates,
} from './ui';

function downloadReport({ items, totals }) {
  const fields = ['sales', 'profit', 'stock_value', 'pcs', 'ml', 'low_stock'];
  const rows = [
    [
      'Branch',
      'Net sales (BDT)',
      'Net profit (BDT)',
      'Stock value (BDT)',
      'Pieces',
      'Millilitres',
      'Low stock',
    ],
    ...[...items, { ...totals, name: 'All branches' }].map(({ name, ...values }) => [
      name,
      ...fields.map((field, index) =>
        index < 3 ? (values[field] / 100).toFixed(2) : values[field],
      ),
    ]),
  ];
  const csv = rows
    .map((row) => row.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'branch-performance.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BranchPerformance({ isAdmin }) {
  const dates = useDates();
  const state = useData('/branch-performance' + dates.query);
  const report = state.data;
  return (
    <>
      <PageHeading
        title="Branch performance"
        actions={
          isAdmin && (
            <Button variant="secondary" disabled={!report} onClick={() => downloadReport(report)}>
              <Download size={16} /> Download CSV
            </Button>
          )
        }
      />
      <Card
        title="Sales and stock by branch"
        subtitle={
          isAdmin
            ? 'Sales and profit use the selected dates. Stock figures show current balances.'
            : 'Sales use the selected dates. Stock figures show current branch balances.'
        }
      >
        <div className="toolbar">
          <DateFilter {...dates} />
        </div>
        <DataState state={state}>
          {report && (
            <Table
              rows={
                isAdmin
                  ? [...report.items, { ...report.totals, id: 'total', name: 'All branches' }]
                  : report.items
              }
              columns={[
                { label: 'Branch', render: (item) => <strong>{item.name}</strong> },
                { label: 'Net sales', right: true, render: (item) => bdt(item.sales) },
                ...(isAdmin
                  ? [{ label: 'Net profit', right: true, render: (item) => bdt(item.profit) }]
                  : []),
                { label: 'Stock value', right: true, render: (item) => bdt(item.stock_value) },
                {
                  label: 'Stock on hand',
                  right: true,
                  render: (item) => qty(item.pcs) + ' pcs · ' + qty(item.ml) + ' mL',
                },
                { label: 'Low stock', right: true, render: (item) => qty(item.low_stock) },
              ]}
            />
          )}
        </DataState>
      </Card>
    </>
  );
}
