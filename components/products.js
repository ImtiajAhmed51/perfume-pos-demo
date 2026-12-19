'use client';
import { useState } from 'react';
import BranchStock from './branch-stock';
import { Plus, Edit3, Boxes } from 'lucide-react';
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
  opts,
  bdt,
  qty,
  moneyInput,
  Badge,
} from './ui';
const blank = {
  sku: '',
  name: '',
  barcode: '',
  kind: 'PCS',
  brand_id: '',
  category_id: '',
  fragrance: '',
  gender: '',
  family: '',
  size_ml: '0',
  source_id: '',
  consume_ml: '0',
  packaging_id: '',
  price: '0',
  opening_stock: '0',
  opening_cost: '0',
  low_stock: '0',
  active: true,
};
const kinds = [
  { value: 'PCS', label: 'Bottled perfume (PCS)' },
  { value: 'ML', label: 'Loose perfume (ML)' },
  { value: 'PACKAGING', label: 'Packaging (PCS)' },
  { value: 'VARIANT', label: 'Decant / refill variant' },
];
export function Products({ canEdit }) {
  const state = useData('/products'),
    brands = useData('/brands'),
    categories = useData('/categories');
  const [search, setSearch] = useState(''),
    [kind, setKind] = useState(''),
    [filter, setFilter] = useState(''),
    [editing, setEditing] = useState(null),
    [branchStock, setBranchStock] = useState(null),
    [master, setMaster] = useState(null);
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(search || kind || filter);
  const products = state.data || [],
    filtered = products.filter(
      (p) =>
        (p.name + ' ' + p.sku + ' ' + (p.barcode || '') + ' ' + (p.brand || ''))
          .toLowerCase()
          .includes(query) &&
        (!kind || p.kind === kind) &&
        (!filter ||
          (filter === 'low' && p.active && p.available <= p.low_stock) ||
          (filter === 'active' && p.active) ||
          (filter === 'inactive' && !p.active)),
    );
  const reload = () => {
    state.reload();
    brands.reload();
    categories.reload();
  };
  return (
    <div className="inventory-workspace">
      <PageHeading
        title="Products & inventory"
        actions={
          canEdit && (
            <>
              <Button onClick={() => setEditing({})}>
                <Plus size={17} /> Add product
              </Button>
            </>
          )
        }
      />
      {state.data && (
        <dl className="summary-strip">
          <div>
            <dt>All SKUs</dt>
            <dd>{products.length}</dd>
          </div>
          <div>
            <dt>Inventory value</dt>
            <dd>{bdt(products.reduce((sum, p) => sum + Number(p.inventory_value), 0))}</dd>
          </div>
          <div>
            <dt>Low stock</dt>
            <dd>{products.filter((p) => p.active && p.available <= p.low_stock).length}</dd>
          </div>
        </dl>
      )}
      <Card
        title="Product catalogue"
        className="inventory-catalogue"
        actions={
          canEdit && (
            <>
              <Button variant="secondary" onClick={() => setMaster('brands')}>
                Brands
              </Button>
              <Button variant="secondary" onClick={() => setMaster('categories')}>
                Categories
              </Button>
            </>
          )
        }
      >
        <div className="inventory-filters">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search name, SKU or barcode"
          />
          <Select
            aria-label="Product type"
            value={kind}
            onChange={setKind}
            placeholder="All types"
            options={kinds}
          />
          <Select
            aria-label="Stock filter"
            value={filter}
            onChange={setFilter}
            placeholder="All statuses"
            options={[
              { value: 'low', label: 'Low stock' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
        </div>
        {hasFilters && state.data && (
          <div className="inventory-filter-summary">
            <span role="status">
              Showing {filtered.length} of {products.length} products
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setKind('');
                setFilter('');
              }}
            >
              Clear filters
            </button>
          </div>
        )}
        <DataState state={state}>
          <Table
            rows={filtered}
            empty={hasFilters ? 'No matching products' : 'No products yet'}
            columns={[
              {
                label: 'Product',
                render: (p) => (
                  <div className="inventory-product">
                    <strong>{p.name}</strong>
                    <small>{[p.sku, p.brand, p.kind].filter(Boolean).join(' · ')}</small>
                    {!p.active && <Badge>Inactive</Badge>}
                  </div>
                ),
              },
              {
                label: 'Available',
                right: true,
                render: (p) => (
                  <>
                    <Badge
                      tone={
                        Number(p.available) === 0
                          ? 'red'
                          : p.available <= p.low_stock
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      {qty(p.available)} {p.kind === 'ML' ? 'ML' : 'PCS'}
                    </Badge>
                    <small className="inventory-row-detail">
                      {p.kind === 'VARIANT' ? (
                        'Shared stock'
                      ) : (
                        <>
                          Stock value <span>{bdt(p.inventory_value)}</span>
                        </>
                      )}
                    </small>
                  </>
                ),
              },
              {
                label: 'Selling price',
                right: true,
                render: (p) => (
                  <>
                    <strong className="inventory-price">{bdt(p.price)}</strong>
                    <small className="inventory-row-detail">
                      Avg. cost <span>{bdt(p.avg_cost)}</span>
                    </small>
                  </>
                ),
              },
              {
                label: 'Actions',
                render: (p) => (
                  <div className="inventory-row-actions">
                    <button
                      className="icon-btn"
                      title="Stock by branch"
                      aria-label={'Stock by branch for ' + p.name}
                      onClick={() => setBranchStock(p)}
                    >
                      <Boxes size={17} />
                    </button>
                    {canEdit && (
                      <button
                        className="icon-btn"
                        title="Edit product"
                        aria-label={'Edit ' + p.name}
                        onClick={() => setEditing(p)}
                      >
                        <Edit3 size={16} />
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </DataState>
      </Card>
      {branchStock && (
        <BranchStock
          product={branchStock}
          close={() => setBranchStock(null)}
          changeThreshold={state.reload}
        />
      )}
      {editing && (
        <ProductForm
          existing={editing}
          products={products}
          brands={brands.data}
          categories={categories.data}
          close={() => setEditing(null)}
          done={() => {
            reload();
            setEditing(null);
          }}
        />
      )}
      {master && (
        <MasterModal
          type={master}
          values={master === 'brands' ? brands.data : categories.data}
          close={() => setMaster(null)}
          done={reload}
        />
      )}
    </div>
  );
}
function ProductForm({ existing, products, brands, categories, close, done }) {
  const edit = !!existing.id;
  const [f, setF] = useState(
    edit
      ? {
          ...blank,
          ...existing,
          low_stock: existing.default_low_stock ?? existing.low_stock,
          price: moneyInput(existing.price),
          brand_id: existing.brand_id || '',
          category_id: existing.category_id || '',
          barcode: existing.barcode || '',
          active: !!existing.active,
        }
      : blank,
  );
  const set = (k, v) => setF((o) => ({ ...o, [k]: v })),
    action = useAction(done);
  const field = (k, label, type = 'text', required = false, hint) => (
    <Field label={label} hint={hint}>
      <Input
        value={f[k]}
        onChange={(v) => set(k, v)}
        type={type}
        required={required}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' && (k === 'price' || k === 'opening_cost') ? '0.01' : undefined}
      />
    </Field>
  );
  const submit = (e) => {
    e.preventDefault();
    action.run(() =>
      api('/products' + (edit ? '/' + existing.id : ''), {
        method: edit ? 'PUT' : 'POST',
        body: {
          ...f,
          opening_stock: edit ? 0 : f.opening_stock,
          source_id: f.kind === 'VARIANT' ? f.source_id : null,
          packaging_id: f.kind === 'VARIANT' ? f.packaging_id : null,
          consume_ml: f.kind === 'VARIANT' ? f.consume_ml : 0,
        },
      }),
    );
  };
  return (
    <Modal
      title={edit ? 'Edit product' : 'Add product'}
      subtitle="Product details, stock tracking and pricing"
      onClose={close}
      large
    >
      <form onSubmit={submit}>
        <Notice error={action.error} />
        <div className="form-grid">
          {field('name', 'Product name', 'text', true)}
          {field('sku', 'SKU / product code', 'text', true)}
          <Field label="Barcode">
            <div className="inline-input">
              <Input
                value={f.barcode}
                onChange={(v) => set('barcode', v)}
                placeholder="Optional scanner code"
              />
            </div>
          </Field>
          <Field label="Stock type">
            <Select
              value={f.kind}
              onChange={(v) => set('kind', v)}
              options={kinds}
              disabled={edit}
            />
          </Field>
          <Field label="Brand">
            <Select
              value={f.brand_id}
              onChange={(v) => set('brand_id', v)}
              placeholder="No brand"
              options={opts(brands)}
            />
          </Field>
          <Field label="Category">
            <Select
              value={f.category_id}
              onChange={(v) => set('category_id', v)}
              placeholder="No category"
              options={opts(categories)}
            />
          </Field>
          {field('fragrance', 'Perfume type')}
          {field('family', 'Fragrance family')}
          <Field label="Gender">
            <Select
              value={f.gender}
              onChange={(v) => set('gender', v)}
              placeholder="Not specified"
              options={['Male', 'Female', 'Unisex']}
            />
          </Field>
          {field('size_ml', 'Bottle size (ML)', 'number')}
          {f.kind === 'VARIANT' && (
            <>
              <Field label="Bulk perfume source">
                <Select
                  value={f.source_id}
                  onChange={(v) => set('source_id', v)}
                  placeholder="Select ML stock"
                  options={opts(products.filter((p) => p.kind === 'ML' && p.active))}
                  required
                  disabled={edit}
                />
              </Field>
              <Field label="Packaging (optional)">
                <Select
                  value={f.packaging_id}
                  onChange={(v) => set('packaging_id', v)}
                  placeholder="No bottle deduction"
                  options={opts(products.filter((p) => p.kind === 'PACKAGING' && p.active))}
                  disabled={edit}
                />
              </Field>
              <Field label="ML per sale">
                <Input
                  type="number"
                  min="1"
                  value={f.consume_ml}
                  onChange={(v) => set('consume_ml', v)}
                  required
                  disabled={edit}
                />
              </Field>
            </>
          )}
          {field(
            'price',
            f.kind === 'ML' ? 'Selling price per ML (BDT)' : 'Selling price (BDT)',
            'number',
            true,
          )}
          {field('low_stock', 'Low stock threshold', 'number', true)}
          {!edit && f.kind !== 'VARIANT' && (
            <>
              {field(
                'opening_stock',
                'Opening stock (' + (f.kind === 'ML' ? 'ML' : 'PCS') + ')',
                'number',
                true,
              )}
              {field('opening_cost', 'Opening cost per unit (BDT)', 'number', true)}
            </>
          )}
          {edit && (
            <Field label="Status">
              <Select
                value={f.active ? 'active' : 'inactive'}
                onChange={(v) => set('active', v === 'active')}
                options={['active', 'inactive']}
              />
            </Field>
          )}
        </div>
        <FormFooter
          busy={action.busy}
          onClose={close}
          label={edit ? 'Save changes' : 'Create product'}
        />
      </form>
    </Modal>
  );
}
function MasterModal({ type, values, close, done }) {
  const [name, setName] = useState(''),
    action = useAction(() => {
      done();
      setName('');
    });
  return (
    <Modal title={type === 'brands' ? 'Manage brands' : 'Manage categories'} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(() => api('/' + type, { method: 'POST', body: { name } }));
        }}
      >
        <Field label="New name">
          <div className="inline-input">
            <Input value={name} onChange={setName} required />
            <Button disabled={action.busy}>Add</Button>
          </div>
        </Field>
        <Notice error={action.error} success={action.success} />
        <div className="master-list">
          {(values || []).map((x) => (
            <Badge key={x.id}>{x.name}</Badge>
          ))}
        </div>
      </form>
    </Modal>
  );
}
