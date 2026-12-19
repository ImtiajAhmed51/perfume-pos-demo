import catalog from './catalog.json';
import { withWorkspace } from './database.mjs';
import {
  accounts,
  addPayment,
  allowedBranches,
  branchStock,
  canViewInvoice,
  createTransfer,
  dashboard,
  inDates,
  postInvoice,
  productView,
  profile,
  publicUser,
  receiveTransfer,
  report,
  requireDemo,
  saveParty,
  saveProduct,
  seedWorkspace,
} from './workspace.mjs';

const sessionKey = 'scentdesk:demo-role';
const seed = () => seedWorkspace(catalog);

function paginate(records, query) {
  const size = 30;
  const offset = (Math.max(1, Number(query.get('page')) || 1) - 1) * size;
  return { items: records.slice(offset, offset + size), has_more: records.length > offset + size };
}

function matches(query, ...fields) {
  const term = (query.get('search') ?? '').trim().toLowerCase();
  return (
    !term ||
    fields.some((value) =>
      String(value ?? '')
        .toLowerCase()
        .includes(term),
    )
  );
}

function findRecord(records, id) {
  const record = records.find((item) => item.id === Number(id));
  requireDemo(record, 'Record not found.', 404);
  return record;
}

function invoiceView(invoice) {
  const { request_payload, ...document } = invoice;
  return {
    ...document,
    receipt: {
      store: document.store,
      paid: document.paid,
      party_name: document.party_name,
      party_phone: document.party_phone,
      payments: document.payments,
    },
  };
}

export async function demoApi(path, options, activeBranch) {
  const { pathname, searchParams: query } = new URL(path, 'https://scentdesk.example');
  const [resource, id, action] = pathname.slice(1).split('/');
  const { method = 'GET', body, signal } = options;
  signal?.throwIfAborted();
  if (resource === 'demo-accounts') return accounts;
  if (resource === 'logout') {
    sessionStorage.removeItem(sessionKey);
    return {};
  }
  if (resource === 'login') {
    const user = accounts.find(
      ({ email, password }) =>
        email === body.email.trim().toLowerCase() && password === body.password,
    );
    requireDemo(user, 'Invalid demo email or password.', 401);
    sessionStorage.setItem(sessionKey, user.role);
    return publicUser(user);
  }
  const user = accounts.find(({ role }) => role === sessionStorage.getItem(sessionKey));
  requireDemo(user, 'Please sign in to the demo.', 401);
  if (resource === 'me') return publicUser(user);
  if (resource === 'store') return profile;
  const branches = allowedBranches(user.role);
  if (resource === 'branches') return branches;
  const branch = Number(activeBranch ?? branches[0].id);
  requireDemo(
    branches.some(({ id }) => id === branch),
    'This role does not have access to that branch.',
    403,
  );
  const admin = user.role === 'admin';
  const supervisor = user.role !== 'cashier';
  const read = method === 'GET';

  return withWorkspace(
    seed,
    (state) => {
      if (resource === 'demo-reset' && method === 'POST' && admin) {
        Object.assign(state, seed());
        return {};
      }
      if (resource === 'products') {
        if (id && (action === 'branch-stock' || action === 'branch-threshold')) {
          return branchStock(state, id, branch, user, body);
        }
        if (read) return state.products.map((product) => productView(state, branch, product));
        requireDemo(admin, 'Administrator access required.', 403);
        return saveProduct(state, branch, id, body, user);
      }
      if (resource === 'brands' || resource === 'categories') {
        const items = state[resource];
        if (read) return items;
        requireDemo(admin, 'Administrator access required.', 403);
        const name = String(body.name ?? '').trim();
        requireDemo(
          name && !items.some((item) => item.name.toLowerCase() === name.toLowerCase()),
          'Enter a unique name.',
        );
        const item = { id: (items.at(-1)?.id ?? 0) + 1, name };
        items.push(item);
        return item;
      }
      const invoices = state.documents.filter((item) => canViewInvoice(item, branch, user));
      if (resource === 'sales' || resource === 'purchases') {
        const type = resource === 'sales' ? 'SALE' : 'PURCHASE';
        requireDemo(type === 'SALE' || admin, 'Administrator access required.', 403);
        if (!read) return postInvoice(state, branch, user, type, body);
        return paginate(
          invoices
            .filter(
              (item) =>
                item.type === type &&
                inDates(item, query) &&
                matches(
                  query,
                  item.party_name,
                  item.id,
                  type[0] + '-' + String(item.id).padStart(6, '0'),
                ),
            )
            .reverse(),
          query,
        );
      }
      if (resource === 'documents') {
        const invoice = findRecord(invoices, id);
        if (read) return invoiceView(invoice);
        requireDemo(
          supervisor && action === 'payment',
          'Payment collection requires manager access.',
          403,
        );
        return addPayment(invoice, body);
      }
      if (resource === 'parties') {
        if (!read) return saveParty(state, user, id, body);
        if (action === 'statement') {
          const party = findRecord(
            state.parties.filter(({ type }) => admin || type === 'customer'),
            id,
          );
          const documents = invoices.filter(({ party_id }) => party_id === party.id);
          return {
            party,
            documents,
            payments: documents.flatMap(({ payments }) => payments),
            returns: [],
          };
        }
        return state.parties
          .filter(({ type }) => admin || type === 'customer')
          .map((party) => ({
            ...party,
            due: invoices
              .filter(({ party_id }) => party_id === party.id)
              .reduce((amount, invoice) => amount + invoice.total - invoice.paid, 0),
          }));
      }
      requireDemo(supervisor, 'Manager access required.', 403);
      if (resource === 'transfer-destinations') return allowedBranches('admin');
      if (resource === 'transfers' || resource === 'transfer-requests') {
        const requestOnly = resource === 'transfer-requests';
        const records = (requestOnly ? state.requests : state.transfers).filter(
          ({ source_id, destination_id }) => source_id === branch || destination_id === branch,
        );
        if (!id)
          return read ? records.reverse() : createTransfer(state, branch, user, body, requestOnly);
        const item = findRecord(records, id);
        if (read) return item;
        if (action === 'receive' && !requestOnly) return receiveTransfer(state, branch, user, item);
        requireDemo(
          action === 'dispatch' && requestOnly && item.source_id === branch,
          'Switch to the source branch to dispatch this request.',
          403,
        );
        if (item.transfer_id) return { id: item.transfer_id };
        return createTransfer(
          state,
          branch,
          user,
          {
            request_id: 'request:' + item.id,
            destination_id: item.destination_id,
            lines: item.items,
            note: item.note,
          },
          false,
          item,
        );
      }
      if (resource === 'branch-performance') return report(state, branch, user, query);
      if (resource === 'dashboard') return dashboard(state, branch, user);
      if (resource === 'collections')
        return invoices
          .filter(({ total, paid }) => total > paid)
          .map((item) => ({
            ...item,
            phone: item.party_phone,
            due: item.total - item.paid,
            age: Math.max(0, Math.floor((Date.now() - Date.parse(item.created_at)) / 86400000)),
          }));
      if (resource === 'movements')
        return paginate(
          state.movements.filter(
            (item) =>
              item.branch_id === branch &&
              inDates(item, query) &&
              matches(query, item.name, item.sku, item.note) &&
              (!query.get('reason') || query.get('reason') === item.reason),
          ),
          query,
        );
      throw Object.assign(new Error('This operation is outside the interactive demo.'), {
        status: 404,
      });
    },
    !read,
  );
}
