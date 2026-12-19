import { findRecord } from './operations.mjs';
import { next, now, publicUser, requireDemo } from './workspace.mjs';

const roles = new Set(['admin', 'manager', 'cashier']);
const validPassword = (value) =>
  typeof value === 'string' && value.length >= 12 && value.length <= 128;

function audit(state, user, action, target) {
  state.audit.push({
    id: next(state.audit),
    actor: user.name,
    action,
    target_id: target,
    created_at: now(),
  });
}

export function administration(state, { resource, id, action, read, user, body }) {
  if (resource === 'store' && read) return state.profile;
  if (resource === 'password') {
    requireDemo(
      user.password === body.current && validPassword(body.next),
      'Check your current password and enter at least 12 characters.',
    );
    user.password = body.next;
    return {};
  }
  requireDemo(user.role === 'admin', 'Administrator access required.', 403);
  if (resource === 'store') {
    requireDemo(
      String(body.name ?? '').trim() &&
        ['en', 'bn'].includes(body.receipt_language) &&
        ['58', '80'].includes(String(body.receipt_width)),
      'Fill in the store name and receipt settings.',
    );
    for (const field of [
      'name',
      'address',
      'phone',
      'receipt_note',
      'receipt_language',
      'receipt_width',
    ])
      state.profile[field] = String(body[field] ?? '');
    return state.profile;
  }
  if (resource === 'audit-log') return state.audit.slice().reverse();
  if (resource === 'branches') {
    const code = String(body.code ?? '')
      .trim()
      .toUpperCase();
    const name = String(body.name ?? '').trim();
    const limit = Number(body.cashier_discount_pct ?? 0);
    requireDemo(
      name &&
        /^[A-Z0-9_-]{1,30}$/.test(code) &&
        ['SHOP', 'WAREHOUSE', 'ONLINE'].includes(body.kind) &&
        Number.isInteger(limit) &&
        limit >= 0 &&
        limit <= 100,
      'Enter valid branch details.',
    );
    requireDemo(
      !state.locations.some((item) => item.id !== Number(id) && item.code === code),
      'Branch code already exists.',
      409,
    );
    const location = id ? findRecord(state.locations, id) : { id: next(state.locations) };
    Object.assign(location, {
      code,
      name,
      kind: body.kind,
      cashier_discount_pct: limit,
    });
    if (!id) {
      state.locations.push(location);
      state.inventory[location.id] = {};
    }
    audit(state, user, id ? 'BRANCH_UPDATED' : 'BRANCH_CREATED', location.id);
    return location;
  }
  if (resource === 'branch-assignments') {
    if (read)
      return Object.entries(state.assignments).flatMap(([userId, ids]) =>
        ids.map((branch_id) => ({ user_id: Number(userId), branch_id })),
      );
    const operator = findRecord(state.users, id);
    const ids = [...new Set((body.branches ?? []).map(Number))];
    requireDemo(
      operator.role !== 'admin' &&
        ids.length &&
        ids.every((id) => state.locations.some((branch) => branch.id === id)),
      'Assign at least one existing branch to this operator.',
    );
    state.assignments[operator.id] = ids;
    audit(state, user, 'BRANCH_ACCESS_CHANGED', operator.id);
    return { id: operator.id };
  }
  if (read) return state.users.map(publicUser);
  if (!id) {
    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '')
      .trim()
      .toLowerCase();
    requireDemo(
      name && /^\S+@\S+\.\S+$/.test(email) && validPassword(body.password) && roles.has(body.role),
      'Enter valid demo operator details.',
    );
    requireDemo(!state.users.some((user) => user.email === email), 'Email already exists.', 409);
    const item = {
      id: next(state.users),
      name,
      email,
      role: body.role,
      password: body.password,
      active: true,
      created_at: now(),
    };
    state.users.push(item);
    audit(state, user, 'USER_CREATED', item.id);
    return publicUser(item);
  }
  const item = findRecord(state.users, id);
  requireDemo(item.id !== user.id, 'You cannot change your own access.', 403);
  if (action === 'role') {
    requireDemo(
      item.role !== 'admin' && ['manager', 'cashier'].includes(body.role),
      'Use a manager or cashier role.',
    );
    item.role = body.role;
    audit(state, user, 'USER_ROLE_CHANGED', item.id);
  } else {
    requireDemo(
      action === 'status' && typeof body.active === 'boolean',
      'Select an account status.',
    );
    item.active = body.active;
    audit(state, user, 'USER_STATUS_CHANGED', item.id);
  }
  return publicUser(item);
}
