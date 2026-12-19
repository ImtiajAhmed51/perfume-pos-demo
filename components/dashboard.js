'use client';

import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Package,
  Plus,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { InvoiceModal, invoiceDue, invoiceReference } from './transactions';
import {
  api,
  Badge,
  bdt,
  Button,
  Card,
  DataState,
  date,
  Notice,
  PageHeading,
  qty,
  Table,
  today,
  useAction,
  useData,
} from './ui';

function OverviewMetric({ icon: Icon, label, value, note }) {
  return (
    <div className="overview-metric">
      <div className="overview-metric-label">
        <Icon aria-hidden="true" size={16} />
        {label}
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function TransactionStatus({ row }) {
  if (row.status === 'RETURNED') return <Badge>Returned</Badge>;
  if (invoiceDue(row) > 0) return <Badge tone="amber">Due</Badge>;
  return <Badge tone="green">Paid</Badge>;
}

export default function Dashboard({ navigate, user }) {
  const state = useData('/dashboard');
  const data = state.data;
  const isAdmin = user.role === 'admin';
  const [selected, setSelected] = useState(null);
  const invoice = useAction(setSelected);
  const openInvoice = (id) => invoice.run(() => api('/documents/' + id));

  return (
    <div className="overview">
      <PageHeading
        title="Overview"
        actions={
          <>
            {isAdmin && (
              <Button variant="secondary" onClick={() => navigate('purchase')}>
                <ShoppingCart size={16} aria-hidden="true" /> New purchase
              </Button>
            )}
            <Button onClick={() => navigate('pos')}>
              <Plus size={17} aria-hidden="true" /> New sale
            </Button>
          </>
        }
      />

      {isAdmin && <CentralOverview navigate={navigate} />}
      <DataState state={state}>
        {data && (
          <>
            <section className="overview-metrics" aria-label="Key figures">
              <OverviewMetric
                icon={ShoppingBag}
                label="Today's sales"
                value={bdt(data.todaySales)}
                note={
                  qty(data.invoices) +
                  (Number(data.invoices) === 1 ? ' posted invoice' : ' posted invoices')
                }
              />
              {isAdmin && (
                <OverviewMetric
                  icon={TrendingUp}
                  label="Today's net profit"
                  value={bdt(data.profit)}
                  note="After recorded expenses"
                />
              )}
              <OverviewMetric
                icon={Package}
                label="Stock value"
                value={bdt(data.stockValue)}
                note="At weighted average cost"
              />
            </section>

            <div className="overview-columns">
              <Card
                title="Recent transactions"
                className="overview-recent"
                actions={
                  <Button variant="ghost" onClick={() => navigate('sales')}>
                    Sales history <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                }
              >
                {invoice.error && (
                  <div className="overview-card-body">
                    <Notice error={invoice.error} />
                  </div>
                )}
                <Table
                  rows={data.recent}
                  empty="No transactions yet"
                  columns={[
                    {
                      label: 'Invoice',
                      render: (row) => (
                        <div className="overview-invoice">
                          <button
                            type="button"
                            className="overview-invoice-link"
                            disabled={invoice.busy}
                            onClick={() => openInvoice(row.id)}
                          >
                            {invoiceReference(row)}
                          </button>
                          <small>
                            {row.party_name || (row.type === 'SALE' ? 'Walk-in' : 'No supplier')}
                          </small>
                          <small>{date(row.created_at)}</small>
                        </div>
                      ),
                    },
                    { label: 'Amount', right: true, render: (row) => bdt(row.total) },
                    { label: 'Status', render: (row) => <TransactionStatus row={row} /> },
                  ]}
                />
              </Card>

              <div className="overview-side">
                <Card
                  title="Stock summary"
                  actions={
                    <Button variant="ghost" onClick={() => navigate('products')}>
                      Inventory <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  }
                >
                  <div className="overview-card-body">
                    <dl className="overview-facts">
                      <div>
                        <dt>Active SKUs</dt>
                        <dd>{qty(data.products)}</dd>
                      </div>
                      <div>
                        <dt>Physical units</dt>
                        <dd>{qty(data.pcs)} PCS</dd>
                      </div>
                      <div>
                        <dt>Bulk perfume</dt>
                        <dd>{qty(data.ml)} ML</dd>
                      </div>
                    </dl>
                    {data.lowItems.length ? (
                      <div className="overview-watchlist">
                        <h3>
                          {qty(data.low)} low stock · {qty(data.out)} out of stock
                        </h3>
                        <ul>
                          {data.lowItems.map((item) => (
                            <li key={item.id}>
                              <span>{item.name}</span>
                              <Badge tone={Number(item.available) === 0 ? 'red' : 'amber'}>
                                {qty(item.available)} {item.kind === 'ML' ? 'ML' : 'PCS'}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="overview-stock-ok">
                        <CheckCircle2 size={16} aria-hidden="true" /> No low-stock items
                      </p>
                    )}
                  </div>
                </Card>

                <Card
                  title="Outstanding balances"
                  actions={
                    <Button variant="ghost" onClick={() => navigate('collections')}>
                      View balances <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  }
                >
                  <div className="overview-card-body">
                    <dl className="overview-facts">
                      <div>
                        <dt>Customer receivable</dt>
                        <dd>{bdt(data.receivable)}</dd>
                      </div>
                      {isAdmin && (
                        <div>
                          <dt>Supplier payable</dt>
                          <dd>{bdt(data.payable)}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </Card>
              </div>
            </div>

            {data.expiring?.length > 0 && (
              <Card
                title="Expiry alerts"
                subtitle="Expired batches and batches due within 30 days"
                actions={
                  <Button variant="ghost" onClick={() => navigate('batches')}>
                    Stock batches <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                }
              >
                <Table
                  rows={data.expiring}
                  columns={[
                    { label: 'Product', field: 'name' },
                    { label: 'Batch', field: 'batch_no' },
                    { label: 'In stock', render: (row) => qty(row.qty) },
                    {
                      label: 'Expiry date',
                      render: (row) => (
                        <Badge tone={row.days_left < 0 ? 'red' : 'amber'}>{row.expiry_date}</Badge>
                      ),
                    },
                  ]}
                />
              </Card>
            )}
          </>
        )}
      </DataState>

      {selected && (
        <InvoiceModal
          data={selected}
          user={user}
          close={() => setSelected(null)}
          done={async () => {
            state.reload();
            await openInvoice(selected.id);
          }}
        />
      )}
    </div>
  );
}

function CentralOverview({ navigate }) {
  const day = today();
  const state = useData('/branch-performance?from=' + day + '&to=' + day);
  return (
    <Card
      title="All branches today"
      actions={
        <Button variant="ghost" onClick={() => navigate('branch-performance')}>
          Branch performance <ArrowRight size={14} aria-hidden="true" />
        </Button>
      }
    >
      <div className="overview-card-body">
        <DataState state={state}>
          {state.data && (
            <dl className="overview-facts">
              <div>
                <dt>Locations</dt>
                <dd>{qty(state.data.items.length)}</dd>
              </div>
              <div>
                <dt>Net sales</dt>
                <dd>{bdt(state.data.totals.sales)}</dd>
              </div>
              <div>
                <dt>Current stock value</dt>
                <dd>{bdt(state.data.totals.stock_value)}</dd>
              </div>
            </dl>
          )}
        </DataState>
      </div>
    </Card>
  );
}
