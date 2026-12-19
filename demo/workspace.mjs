import { checkoutPoisha, checkoutQuantity } from '../components/checkout-numbers.mjs';

export const accounts = [
  { id: 1, label: 'Admin', role: 'admin', email: 'demo-admin@example.test' },
  {
    id: 2,
    label: 'Manager',
    role: 'manager',
    email: 'demo-manager@example.test',
  },
  {
    id: 3,
    label: 'Cashier',
    role: 'cashier',
    email: 'demo-cashier@example.test',
  },
].map((user) => ({
  ...user,
  name: 'Demo ' + user.label,
  password: 'ScentDesk-Demo',
}));
export const profile = {
  name: 'Walian Perfumes',
  address: 'Demo showroom, Dhaka',
  receipt_width: '80',
  receipt_language: 'en',
  receipt_note: 'Thank you for shopping with us!',
};
const locations = [
  { id: 1, name: 'Main', code: 'MAIN', kind: 'SHOP', cashier_discount_pct: 5 },
  {
    id: 2,
    name: 'Dhanmondi',
    code: 'DHAN',
    kind: 'SHOP',
    cashier_discount_pct: 5,
  },
  {
    id: 3,
    name: 'Tejgaon Warehouse',
    code: 'TEJ',
    kind: 'WAREHOUSE',
    cashier_discount_pct: 0,
  },
];
const methods = new Set(['CASH', 'CARD', 'BKASH', 'BANK', 'MOBILE']);
export const now = () => new Date().toISOString();
export const day = (timestamp) =>
  new Date(new Date(timestamp).getTime() + 21600000).toISOString().slice(0, 10);
export const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
export const next = (items) => (items.at(-1)?.id ?? 0) + 1;

export function requireDemo(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function money(value) {
  const amount = checkoutPoisha(value, { empty: null });
  requireDemo(amount !== null, 'Enter a valid amount with up to two decimal places.');
  return amount;
}

export function quantity(value) {
  const count = checkoutQuantity(value);
  requireDemo(count !== null, 'Enter a positive whole quantity.');
  return count;
}

export function publicUser({ id, name, email, role, active, created_at }) {
  return { id, name, email, role, active, created_at };
}

export function staffDefaults() {
  return {
    locations: structuredClone(locations),
    users: accounts.map((user) => ({
      ...user,
      active: true,
      created_at: now(),
    })),
    assignments: { 2: [1, 2], 3: [2] },
    profile: { ...profile },
    audit: [],
    expenses: [],
    shifts: [],
    closings: [],
    orders: [],
    batches: [],
  };
}

export function upgradeWorkspace(state) {
  if (!state.locations) Object.assign(state, staffDefaults());
  return state;
}

export function allowedBranches(state, user) {
  return state.locations.filter(
    ({ id }) => user.role === 'admin' || (state.assignments[user.id] ?? [1]).includes(id),
  );
}

export function seedWorkspace(catalog) {
  const ids = new Map(catalog.map((item, index) => [item.sku, index + 1]));
  const products = catalog.map(
    ({ opening_cost, opening_stock, source, packaging, ...item }, index) => ({
      ...item,
      id: index + 1,
      price: money(item.price),
      active: true,
      barcode: '',
      source_id: ids.get(source) ?? null,
      packaging_id: ids.get(packaging) ?? null,
      category_id: item.kind === 'ML' ? 2 : 1,
    }),
  );
  const inventory = {};
  for (const location of locations) {
    inventory[location.id] = {};
    for (const item of catalog) {
      if (item.kind === 'VARIANT') continue;
      const stock =
        location.id === 1
          ? item.opening_stock
          : location.id === 2
            ? Math.ceil(item.opening_stock / 2)
            : item.opening_stock * 2;
      inventory[location.id][ids.get(item.sku)] = {
        stock,
        value: stock * money(item.opening_cost),
      };
    }
  }
  return {
    ...staffDefaults(),
    products,
    inventory,
    documents: [],
    transfers: [],
    requests: [],
    movements: [],
    brands: [],
    categories: [
      { id: 1, name: 'Perfume & accessories' },
      { id: 2, name: 'Perfume oils' },
    ],
    parties: [
      {
        id: 1,
        type: 'customer',
        name: 'Amina Rahman',
        phone: '01700000201',
        active: true,
      },
      {
        id: 2,
        type: 'customer',
        name: 'Rafi Hasan',
        phone: '01800000203',
        active: true,
      },
      {
        id: 3,
        type: 'supplier',
        name: 'Dhaka Fragrance Supply',
        phone: '01700000301',
        active: true,
      },
    ],
  };
}

const getBalance = (state, branch, product) =>
  state.inventory[branch][product] ?? { stock: 0, value: 0 };

export function productView(state, branch, product) {
  const { stock, value } = getBalance(state, branch, product.id);
  const variant = product.kind === 'VARIANT';
  const available = variant
    ? Math.min(
        Math.floor(getBalance(state, branch, product.source_id).stock / product.consume_ml),
        product.packaging_id ? getBalance(state, branch, product.packaging_id).stock : Infinity,
      )
    : stock;
  return {
    ...product,
    stock,
    available,
    stock_value: value,
    inventory_value: value,
    value,
    low_stock: product.thresholds?.[branch] ?? product.low_stock,
    branch_low_stock: product.thresholds?.[branch],
    avg_cost: stock ? Math.round(value / stock) : 0,
    branch_id: branch,
    default_low_stock: product.low_stock,
    category: state.categories.find(({ id }) => id === product.category_id)?.name,
    brand: state.brands.find(({ id }) => id === product.brand_id)?.name,
  };
}

export function findProduct(state, id) {
  const product = state.products.find((item) => item.id === Number(id));
  requireDemo(product, 'Product not found.', 404);
  return product;
}

export function stockChange(
  state,
  branch,
  product,
  delta,
  value,
  reason,
  user,
  note = '',
  batchId,
  carried = [],
) {
  const balance = getBalance(state, branch, product.id);
  requireDemo(product.kind !== 'VARIANT', 'Select a physical stock item.');
  const stock = balance.stock + delta;
  requireDemo(stock >= 0, 'Insufficient stock for ' + product.name + '.', 409);
  let change = value;
  if (delta < 0) {
    const currentStock = BigInt(balance.stock);
    const deductedValue =
      (BigInt(balance.value) * BigInt(-delta) + currentStock / 2n) / currentStock;
    change = -Number(deductedValue);
  }
  const updatedValue = balance.value + change;
  requireDemo(
    Number.isSafeInteger(stock) && Number.isSafeInteger(updatedValue),
    'Stock exceeds the supported range.',
  );
  if (delta < 0) {
    const batches = state.batches.filter(
      (lot) => lot.branch_id === branch && lot.product_id === product.id && lot.qty > 0,
    );
    const selected = batchId ? batches.filter(({ id }) => id === Number(batchId)) : batches;
    requireDemo(
      !batchId || selected[0]?.qty >= -delta,
      'Insufficient quantity in the selected batch.',
      409,
    );
    let remaining = -delta;
    for (const lot of selected) {
      const qty = Math.min(lot.qty, remaining);
      if (!qty) break;
      lot.qty -= qty;
      remaining -= qty;
      carried.push({ qty, number: lot.batch_no, expiry: lot.expiry_date });
    }
  }
  state.inventory[branch][product.id] = { stock, value: updatedValue };
  state.movements.push({
    id: next(state.movements),
    branch_id: branch,
    product_id: product.id,
    name: product.name,
    sku: product.sku,
    kind: product.kind,
    qty_delta: delta,
    value_delta: change,
    stock_after: stock,
    created_at: now(),
    reason,
    operator: user.name,
    note,
  });
  return -change;
}

export function addBatch(state, branch, product, qty, batch) {
  const batch_no = String(batch.number ?? '').trim();
  const expiry_date = batch.expiry || null;
  requireDemo(batch_no, 'Enter a batch number.');
  const existing = state.batches.find(
    (lot) =>
      lot.branch_id === branch &&
      lot.product_id === product.id &&
      lot.batch_no === batch_no &&
      lot.expiry_date === expiry_date,
  );
  if (existing) existing.qty += qty;
  else
    state.batches.push({
      id: next(state.batches),
      branch_id: branch,
      product_id: product.id,
      name: product.name,
      sku: product.sku,
      kind: product.kind,
      qty,
      batch_no,
      expiry_date,
      received_at: now(),
    });
}

export function branchBatches(state, branch) {
  const today = Date.parse(day(now()));
  return state.batches
    .filter((lot) => lot.branch_id === branch && lot.qty > 0)
    .map((lot) => ({
      ...lot,
      age: Math.max(0, (today - Date.parse(day(lot.received_at))) / 86400000),
      days_left: lot.expiry_date ? (Date.parse(lot.expiry_date) - today) / 86400000 : null,
    }));
}

export function saveProduct(state, branch, id, input, user) {
  const existing = id ? findProduct(state, id) : null;
  const sku = String(input.sku ?? '').trim();
  const name = String(input.name ?? '').trim();
  const barcode = String(input.barcode ?? '').trim();
  requireDemo(sku && name, 'Enter a name and SKU.');
  requireDemo(
    !state.products.some(
      (item) =>
        item.id !== existing?.id &&
        (item.sku.toLowerCase() === sku.toLowerCase() ||
          (barcode && item.barcode.toLowerCase() === barcode.toLowerCase())),
    ),
    'SKU or barcode already exists.',
    409,
  );
  const kind = input.kind;
  requireDemo(
    ['PCS', 'ML', 'PACKAGING', 'VARIANT'].includes(kind) && (!existing || existing.kind === kind),
    'Select a valid product type.',
  );
  const product = {
    id: existing?.id ?? next(state.products),
    name,
    sku,
    barcode,
    kind,
    price: money(input.price || '0'),
    active: Boolean(input.active),
    category_id: Number(input.category_id) || null,
    brand_id: Number(input.brand_id) || null,
    low_stock: Number(input.low_stock) || 0,
    size_ml: Number(input.size_ml) || 0,
    fragrance: String(input.fragrance ?? ''),
    family: String(input.family ?? ''),
    gender: String(input.gender ?? ''),
  };
  if (kind === 'VARIANT') {
    const source = findProduct(state, input.source_id);
    const packaging = input.packaging_id ? findProduct(state, input.packaging_id) : null;
    requireDemo(
      source.kind === 'ML' && (!packaging || packaging.kind === 'PACKAGING'),
      'Select bulk oil and packaging.',
    );
    Object.assign(product, {
      source_id: source.id,
      packaging_id: packaging?.id ?? null,
      consume_ml: quantity(input.consume_ml),
    });
  }
  if (existing) Object.assign(existing, product);
  else {
    state.products.push(product);
    if (Number(input.opening_stock)) {
      const count = quantity(input.opening_stock);
      stockChange(
        state,
        branch,
        product,
        count,
        count * money(input.opening_cost || '0'),
        'OPENING',
        user,
      );
    }
  }
  return { id: product.id };
}

function payment(method, amount, id, document_id, request_id) {
  requireDemo(methods.has(method), 'Select a valid payment method.');
  return { id, document_id, method, amount, request_id, created_at: now() };
}

export function canViewInvoice(document, branch, user) {
  return (
    document.branch_id === branch &&
    (user.role === 'admin' ||
      (document.type === 'SALE' && (user.role === 'manager' || document.created_by === user.id)))
  );
}

export function postInvoice(state, branch, user, type, body) {
  const prior = state.documents.find((item) => item.request_id === body.request_id);
  if (prior) {
    requireDemo(
      prior.branch_id === branch &&
        prior.created_by === user.id &&
        prior.type === type &&
        prior.request_payload ===
          JSON.stringify(body, (key, value) => (key === 'approval' ? undefined : value)),
      'This request was already used for a different invoice.',
      409,
    );
    return { id: prior.id };
  }
  const purchase = type === 'PURCHASE';
  requireDemo(
    body.request_id && Array.isArray(body.lines) && body.lines.length,
    'Add at least one product.',
  );
  const id = next(state.documents);
  const lines = body.lines.map((line, index) => {
    const product = findProduct(state, line.product_id);
    requireDemo(
      product.active && (purchase ? product.kind !== 'VARIANT' : product.kind !== 'PACKAGING'),
      'Product is unavailable.',
    );
    const qty = quantity(line.qty);
    const unit =
      purchase && product.kind === 'ML' ? line.unit : product.kind === 'ML' ? 'ML' : 'PCS';
    requireDemo(unit === 'ML' || unit === 'L' || unit === 'PCS', 'Select a valid purchase unit.');
    const unit_price = purchase ? money(line.unit_price) : product.price;
    return {
      id: index + 1,
      product_id: product.id,
      name: product.name,
      sku: product.sku,
      qty,
      unit,
      unit_price,
      total: qty * unit_price,
    };
  });
  const subtotal = sum(lines, (line) => line.total);
  const discount = money(body.discount ?? '0');
  const total = subtotal - discount;
  requireDemo(
    Number.isSafeInteger(subtotal) && total >= 0,
    'Check the invoice total and discount.',
  );
  requireDemo(
    body.expectedTotal === undefined || body.expectedTotal === total,
    'Order total no longer matches POS prices',
    409,
  );
  if (
    user.role === 'cashier' &&
    BigInt(discount) * 100n >
      BigInt(subtotal) *
        BigInt(state.locations.find(({ id }) => id === branch).cashier_discount_pct)
  ) {
    requireDemo(
      state.users.some(
        (account) =>
          account.active &&
          account.role !== 'cashier' &&
          account.email === body.approval?.email &&
          account.password === body.approval?.password,
      ),
      'Manager approval is required for this discount.',
      403,
    );
  }
  const tenders = body.payments ?? [{ method: body.method, amount: body.paid ?? '0' }];
  const payments = tenders
    .map((part, index) => payment(part.method, money(part.amount), index + 1, id))
    .filter(({ amount }) => amount > 0);
  const paid = sum(payments, ({ amount }) => amount);
  requireDemo(paid <= total, 'Payment cannot exceed the invoice total.');
  const party = state.parties.find(({ id }) => id === Number(body.party_id));
  requireDemo(
    !body.party_id || (party?.active && party.type === (purchase ? 'supplier' : 'customer')),
    'Select a valid customer or supplier.',
  );
  requireDemo(paid === total || party, 'Select a customer or supplier for an outstanding balance.');
  let cost = 0;
  for (const [index, line] of lines.entries()) {
    const product = findProduct(state, line.product_id);
    if (purchase) {
      stockChange(
        state,
        branch,
        product,
        line.qty * (line.unit === 'L' ? 1000 : 1),
        line.total,
        'PURCHASE',
        user,
        body.note,
      );
      if (body.lines[index].batch)
        addBatch(
          state,
          branch,
          product,
          line.qty * (line.unit === 'L' ? 1000 : 1),
          body.lines[index].batch,
        );
    } else if (product.kind === 'VARIANT') {
      cost += stockChange(
        state,
        branch,
        findProduct(state, product.source_id),
        -line.qty * product.consume_ml,
        0,
        'SALE',
        user,
        body.note,
      );
      if (product.packaging_id) {
        cost += stockChange(
          state,
          branch,
          findProduct(state, product.packaging_id),
          -line.qty,
          0,
          'SALE',
          user,
          body.note,
        );
      }
    } else cost += stockChange(state, branch, product, -line.qty, 0, 'SALE', user, body.note);
  }
  state.documents.push({
    id,
    branch_id: branch,
    created_by: user.id,
    request_id: body.request_id,
    request_payload: JSON.stringify(body, (key, value) => (key === 'approval' ? undefined : value)),
    type,
    subtotal,
    discount,
    total,
    paid,
    cost,
    lines,
    payments,
    status: 'POSTED',
    created_at: now(),
    store: { ...state.profile },
    party_id: party?.id,
    party_name: party?.name,
    party_phone: party?.phone,
    returned_total: 0,
    refunded: 0,
    note: body.note,
  });
  return { id };
}

export function addPayment(invoice, body, user) {
  const amount = money(body.amount);
  const prior = invoice.payments.find(
    ({ request_id }) => request_id && request_id === body.request_id,
  );
  if (prior) {
    requireDemo(
      prior.amount === amount && prior.method === body.method,
      'This payment request has already been used.',
      409,
    );
    return { id: invoice.id };
  }
  requireDemo(
    amount > 0 && amount <= invoice.total - invoice.paid,
    'Enter a payment within the outstanding balance.',
  );
  invoice.payments.push({
    ...payment(body.method, amount, next(invoice.payments), invoice.id, body.request_id),
    created_by: user?.id,
  });
  invoice.paid += amount;
  return { id: invoice.id };
}

function transferRoute(state, source, destination) {
  const from = state.locations.find(({ id }) => id === source);
  const to = state.locations.find(({ id }) => id === destination);
  requireDemo(from && to && source !== destination, 'Choose two different branches.');
  return {
    source_id: source,
    destination_id: destination,
    source: from.name,
    destination: to.name,
  };
}

function transferItems(state, lines) {
  requireDemo(Array.isArray(lines) && lines.length, 'Add items to transfer.');
  return lines.map((line) => {
    const product = findProduct(state, line.product_id);
    requireDemo(
      product.active && product.kind !== 'VARIANT',
      'Select an active physical stock item.',
    );
    return {
      product_id: product.id,
      name: product.name,
      kind: product.kind,
      qty: quantity(line.qty),
    };
  });
}

export function createTransfer(state, branch, user, body, requestOnly, linked) {
  const source = requestOnly ? Number(body.source_id) : branch;
  const destination = requestOnly ? branch : Number(body.destination_id);
  const route = transferRoute(state, source, destination);
  const records = requestOnly ? state.requests : state.transfers;
  const items = transferItems(state, body.lines);
  const prior = records.find(({ request_id }) => request_id === body.request_id);
  requireDemo(body.request_id, 'Missing stock transfer request ID.');
  if (prior) {
    requireDemo(
      prior.source_id === source &&
        prior.destination_id === destination &&
        JSON.stringify(
          requestOnly ? prior.items : prior.lines.map(({ value, lots, ...line }) => line),
        ) === JSON.stringify(items),
      'This stock transfer request ID has already been used.',
      409,
    );
    return { id: prior.id };
  }
  const id = next(records);
  const record = { ...route, id, note: body.note, request_id: body.request_id };
  if (requestOnly) {
    records.push({ ...record, items, transfer_id: null });
  } else {
    const lines = items.map((line) => {
      const lots = [];
      const value = stockChange(
        state,
        source,
        findProduct(state, line.product_id),
        -line.qty,
        0,
        'TRANSFER_OUT',
        user,
        body.note,
        undefined,
        lots,
      );
      return { ...line, value, lots };
    });
    records.push({
      ...record,
      lines,
      status: 'IN_TRANSIT',
      dispatched_at: now(),
    });
    if (linked) linked.transfer_id = id;
  }
  return { id };
}

export function receiveTransfer(state, branch, user, item) {
  requireDemo(
    item.destination_id === branch,
    'Switch to the destination branch to receive this transfer.',
    403,
  );
  if (item.status === 'RECEIVED') return { id: item.id };
  for (const line of item.lines) {
    stockChange(
      state,
      branch,
      findProduct(state, line.product_id),
      line.qty,
      line.value,
      'TRANSFER_IN',
      user,
      item.note,
    );
    for (const lot of line.lots ?? [])
      addBatch(state, branch, findProduct(state, line.product_id), lot.qty, lot);
  }
  item.status = 'RECEIVED';
  item.received_at = now();
  return { id: item.id };
}

export function inDates(item, query) {
  const date = day(item.created_at);
  return (
    (!query.get('from') || date >= query.get('from')) &&
    (!query.get('to') || date <= query.get('to'))
  );
}

export function branchFigures(state, branch, query) {
  const products = state.products
    .filter(({ active }) => active)
    .map((item) => productView(state, branch.id, item));
  const sales = state.documents.filter(
    (item) => item.type === 'SALE' && item.branch_id === branch.id && inDates(item, query),
  );
  return {
    id: branch.id,
    name: branch.name,
    sales: sum(sales, ({ total }) => total),
    profit:
      sum(sales, ({ total, cost }) => total - cost) -
      sum(
        state.expenses.filter(
          (expense) => expense.branch_id === branch.id && inDates(expense, query),
        ),
        ({ amount }) => amount,
      ),
    stock_value: sum(products, ({ stock_value }) => stock_value),
    pcs: sum(products, ({ kind, stock }) => (kind !== 'ML' ? stock : 0)),
    ml: sum(products, ({ kind, stock }) => (kind === 'ML' ? stock : 0)),
    low_stock: products.filter(({ available, low_stock }) => available <= low_stock).length,
    invoices: sales.length,
  };
}

export function report(state, branch, user, query) {
  const items = state.locations
    .filter(({ id }) => user.role === 'admin' || id === branch)
    .map((location) => branchFigures(state, location, query));
  const fields = ['sales', 'profit', 'stock_value', 'pcs', 'ml', 'low_stock'];
  const totals = Object.fromEntries(
    fields.map((field) => [field, sum(items, (item) => item[field])]),
  );
  return { items, totals };
}

export function dashboard(state, branch, user) {
  const date = day(now());
  const figures = branchFigures(
    state,
    state.locations.find(({ id }) => id === branch),
    new URLSearchParams({ from: date, to: date }),
  );
  const documents = state.documents.filter((item) => canViewInvoice(item, branch, user));
  const products = state.products
    .filter(({ active }) => active)
    .map((product) => productView(state, branch, product));
  const lowItems = products.filter(({ available, low_stock }) => available <= low_stock);
  return {
    todaySales: figures.sales,
    profit: figures.profit,
    invoices: figures.invoices,
    stockValue: figures.stock_value,
    pcs: figures.pcs,
    ml: figures.ml,
    products: products.length,
    expiring: branchBatches(state, branch).filter(
      ({ days_left }) => days_left !== null && days_left <= 30,
    ),
    lowItems: lowItems.slice(0, 8),
    low: lowItems.length,
    out: products.filter(({ available }) => available === 0).length,
    recent: documents.slice(-8).reverse(),
    receivable: sum(
      documents.filter(({ type }) => type === 'SALE'),
      ({ total, paid }) => total - paid,
    ),
    payable: sum(
      documents.filter(({ type }) => type === 'PURCHASE'),
      ({ total, paid }) => total - paid,
    ),
  };
}

export function branchStock(state, productId, branch, user, input) {
  const product = findProduct(state, productId);
  if (input) {
    requireDemo(user.role !== 'cashier', 'Manager access required.', 403);
    requireDemo(
      input.low_stock === null || (Number.isInteger(input.low_stock) && input.low_stock >= 0),
      'Enter a valid quantity.',
    );
    product.thresholds = { ...product.thresholds, [branch]: input.low_stock };
    return { id: product.id };
  }
  return state.locations.map((location) => ({
    branch_id: location.id,
    name: location.name,
    available: productView(state, location.id, product).available,
  }));
}

export function saveParty(state, user, id, body) {
  const existing = id ? state.parties.find((party) => party.id === Number(id)) : null;
  requireDemo(!id || existing, 'Contact not found.', 404);
  const type = existing?.type ?? body.type;
  requireDemo(
    type === 'customer' || (type === 'supplier' && user.role === 'admin'),
    'Contact access denied.',
    403,
  );
  const name = String(body.name ?? '').trim();
  requireDemo(name, 'Enter a contact name.');
  const record = {
    id: existing?.id ?? next(state.parties),
    type,
    name,
    phone: String(body.phone ?? ''),
    address: String(body.address ?? ''),
    active: user.role === 'admin' ? body.active !== false : (existing?.active ?? true),
  };
  if (existing) Object.assign(existing, record);
  else state.parties.push(record);
  return record;
}
