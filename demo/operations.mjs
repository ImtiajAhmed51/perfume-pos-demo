import {
  branchBatches,
  day,
  findProduct,
  inDates,
  money,
  next,
  now,
  postInvoice,
  productView,
  quantity,
  requireDemo,
  stockChange,
  sum,
} from './workspace.mjs';

const wallets = {
  CASH: 'cash',
  CARD: 'bank',
  BANK: 'bank',
  BKASH: 'mobile',
  MOBILE: 'mobile',
};
const adjustmentReasons = new Set([
  'GAIN',
  'LOSS',
  'DAMAGE',
  'LEAKAGE',
  'EVAPORATION',
  'COUNT',
  'EXPIRED',
]);
const branchRecords = (items, branch) => items.filter(({ branch_id }) => branch_id === branch);

export function findRecord(records, id) {
  const record = records.find((item) => item.id === Number(id));
  requireDemo(record, 'Record not found.', 404);
  return record;
}

function cashMovements(state, branch) {
  const payments = branchRecords(state.documents, branch).flatMap((invoice) =>
    invoice.payments.map((payment) => ({
      ...payment,
      actor: payment.created_by ?? invoice.created_by,
      amount: payment.amount * (invoice.type === 'SALE' ? 1 : -1),
    })),
  );
  return [
    ...payments,
    ...branchRecords(state.expenses, branch).map((expense) => ({
      ...expense,
      actor: expense.created_by,
      amount: -expense.amount,
    })),
  ];
}

function shiftExpected(state, branch, shift) {
  const totals = { cash: shift.opening_cash, bank: 0, mobile: 0 };
  for (const item of cashMovements(state, branch)) {
    if (item.actor === shift.created_by && item.created_at >= shift.opened_at)
      totals[wallets[item.method]] += item.amount;
  }
  return totals;
}

const signedMoney = (input) =>
  String(input).startsWith('-') ? -money(String(input).slice(1)) : money(input);

export function shifts(state, context) {
  const { branch, user, resource, id, read, body, query } = context;
  const list = branchRecords(state.shifts, branch);
  const current = list.find((shift) => shift.created_by === user.id && !shift.closed_at);
  if (resource === 'shifts')
    return list
      .filter(
        (shift) =>
          (user.role !== 'cashier' || shift.created_by === user.id) &&
          inDates({ created_at: shift.opened_at }, query),
      )
      .reverse();
  if (resource === 'branch-cashiers')
    return state.users
      .filter(
        (operator) =>
          operator.role === 'cashier' && (state.assignments[operator.id] ?? [1]).includes(branch),
      )
      .map(({ id, name, active }) => ({
        id,
        name,
        active,
        opened_at: list.find((shift) => shift.created_by === id && !shift.closed_at)?.opened_at,
      }));
  if (read) return current ? { ...current, expected: shiftExpected(state, branch, current) } : null;
  if (id === 'open') {
    requireDemo(!current, 'Close the current shift first.', 409);
    const shift = {
      id: next(state.shifts),
      branch_id: branch,
      created_by: user.id,
      operator: user.name,
      opening_cash: money(body.cash),
      opened_at: now(),
    };
    state.shifts.push(shift);
    return { id: shift.id };
  }
  requireDemo(id === 'close' && current, 'There is no open shift.', 409);
  const expected = shiftExpected(state, branch, current);
  const counted = {
    cash: money(body.cash),
    bank: signedMoney(body.bank),
    mobile: signedMoney(body.mobile),
  };
  const difference = {};
  for (const key of Object.keys(expected)) {
    current['expected_' + key] = expected[key];
    current['counted_' + key] = counted[key];
    difference[key] = counted[key] - expected[key];
  }
  Object.assign(current, { closed_at: now(), closing_note: body.note });
  return { id: current.id, expected, counted, difference };
}

export function dayClosing(state, { branch, user, id, read, body }) {
  requireDemo(
    /^\d{4}-\d{2}-\d{2}$/.test(id ?? '') && id <= day(now()),
    'Select a valid business date.',
  );
  const open_shifts = branchRecords(state.shifts, branch).filter(
    (shift) => !shift.closed_at && day(shift.opened_at) <= id,
  ).length;
  const cash_movement = sum(
    cashMovements(state, branch).filter(
      (payment) => payment.method === 'CASH' && day(payment.created_at) === id,
    ),
    ({ amount }) => amount,
  );
  const closing = state.closings.find((row) => row.branch_id === branch && row.day === id);
  if (read) return { day: id, closing, open_shifts, cash_movement };
  requireDemo(
    !closing && !open_shifts,
    'Close all open shifts before closing an unclosed business day.',
    409,
  );
  const record = {
    id: next(state.closings),
    branch_id: branch,
    day: id,
    cash_movement,
    opening_cash: money(body.opening_cash),
    counted_cash: money(body.counted_cash),
    operator: user.name,
    closed_at: now(),
    note: body.note,
  };
  state.closings.push(record);
  return record;
}

export function expenses(state, { branch, user, read, body, query }, paginate) {
  if (read)
    return paginate(
      branchRecords(state.expenses, branch)
        .filter((item) => inDates(item, query))
        .reverse(),
      query,
    );
  const { method, request_id, note } = body;
  const category = String(body.category ?? '').trim();
  const amount = money(body.amount);
  requireDemo(
    category && amount > 0 && ['CASH', 'BANK', 'MOBILE'].includes(method) && request_id,
    'Enter a category and a valid payment.',
  );
  const prior = state.expenses.find((item) => item.request_id === request_id);
  if (prior) {
    requireDemo(
      prior.branch_id === branch &&
        prior.amount === amount &&
        prior.category === category &&
        prior.method === method,
      'Expense request ID already used.',
      409,
    );
    return { id: prior.id };
  }
  const record = {
    id: next(state.expenses),
    branch_id: branch,
    created_by: user.id,
    created_at: now(),
    category,
    amount,
    method,
    request_id,
    note,
  };
  state.expenses.push(record);
  return { id: record.id };
}

export function adjustments(state, { branch, user, body }) {
  const product = findProduct(state, body.product_id);
  const { reason, note, batch_id } = body;
  requireDemo(
    adjustmentReasons.has(reason) && String(note ?? '').trim(),
    'Select a reason and enter a note.',
  );
  const count = reason === 'COUNT' && String(body.qty).trim() === '0' ? 0 : quantity(body.qty);
  const stock = productView(state, branch, product).stock;
  const delta = reason === 'COUNT' ? count - stock : reason === 'GAIN' ? count : -count;
  if (delta)
    stockChange(
      state,
      branch,
      product,
      delta,
      delta > 0 ? delta * money(body.unit_cost || '0') : 0,
      reason,
      user,
      note,
      batch_id,
    );
  return { id: product.id };
}

export function reorder(state, branch) {
  const orders = branchRecords(state.orders, branch).filter(({ status }) => status === 'OPEN');
  return state.products
    .filter((item) => item.active && item.kind !== 'VARIANT')
    .map((item) => {
      const product = productView(state, branch, item);
      const on_order = sum(
        orders.flatMap(({ lines }) => lines).filter(({ product_id }) => product_id === product.id),
        ({ qty, received_qty }) => qty - received_qty,
      );
      return {
        ...product,
        on_order,
        suggested: Math.max(0, 2 * product.low_stock - product.available - on_order),
      };
    })
    .filter(({ available, low_stock }) => available <= low_stock);
}

export function purchaseOrders(state, { branch, user, id, action, read, body }) {
  const list = branchRecords(state.orders, branch);
  if (!id && read) return list.reverse();
  if (!id) {
    const supplier = state.parties.find(({ id }) => id === Number(body.supplier_id));
    requireDemo(
      supplier?.type === 'supplier' && supplier.active && body.lines?.length && body.request_id,
      'Choose a supplier and add at least one item.',
    );
    const prior = list.find(({ request_id }) => request_id === body.request_id);
    if (prior) return { id: prior.id };
    const lines = body.lines.map((line, index) => {
      const product = findProduct(state, line.product_id);
      requireDemo(
        product.active && product.kind !== 'VARIANT',
        'Choose an active physical stock item.',
      );
      return {
        id: index + 1,
        product_id: product.id,
        name: product.name,
        kind: product.kind,
        qty: quantity(line.qty),
        unit_cost: money(line.unit_cost),
        received_qty: 0,
      };
    });
    requireDemo(
      new Set(lines.map(({ product_id }) => product_id)).size === lines.length,
      'Add each product once.',
    );
    const order = {
      id: next(state.orders),
      branch_id: branch,
      supplier_id: supplier.id,
      supplier: supplier.name,
      expected_date: body.expected_date,
      note: body.note,
      request_id: body.request_id,
      status: 'OPEN',
      lines,
      receipts: [],
    };
    state.orders.push(order);
    return { id: order.id };
  }
  const order = findRecord(list, id);
  if (read) return order;
  const prior = order.receipts.find(({ request_id }) => request_id === body?.request_id);
  if (action === 'receive' && prior) return { id: prior.id };
  requireDemo(order.status === 'OPEN', 'This purchase order is already closed.', 409);
  if (action === 'cancel') {
    order.status = 'CANCELLED';
    return { id: order.id };
  }
  requireDemo(
    action === 'receive' &&
      body.lines?.length &&
      new Set(body.lines.map(({ line_id }) => Number(line_id))).size === body.lines.length,
    'Choose at least one order line and enter each line once.',
  );
  const lines = body.lines.map((line) => {
    const item = findRecord(order.lines, line.line_id);
    const qty = quantity(line.qty);
    requireDemo(qty <= item.qty - item.received_qty, 'Quantity exceeds the remaining order.', 409);
    item.received_qty += qty;
    return {
      product_id: item.product_id,
      qty,
      unit: item.kind === 'ML' ? 'ML' : 'PCS',
      unit_price: line.unit_cost ?? (item.unit_cost / 100).toFixed(2),
      batch: line.batch,
    };
  });
  const result = postInvoice(state, branch, user, 'PURCHASE', {
    ...body,
    party_id: order.supplier_id,
    note: 'Purchase order PO-' + order.id,
    lines,
  });
  order.receipts.push({ ...result, request_id: body.request_id });
  if (order.lines.every(({ qty, received_qty }) => qty === received_qty)) order.status = 'RECEIVED';
  return result;
}

export { branchBatches };
