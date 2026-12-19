const maxInputPoisha = 999_999_999_999;
const maxTotalPoisha = 9_000_000_000_000_000;
const maxQuantity = 100_000_000;
const digits = (value) =>
  String(value ?? '')
    .trim()
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));

export function checkoutPoisha(value, { empty = 0 } = {}) {
  const text = digits(value);
  if (!text) return empty;
  const match = /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})?(?:\.(\d{0,2}))?$/.exec(text);
  if (!match || (!match[1] && !match[2])) return null;
  const whole = Number((match[1] ?? '').replaceAll(',', ''));
  const poisha = whole * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(poisha) && poisha <= maxInputPoisha ? poisha : null;
}

export function checkoutDecimal(poisha) {
  return Math.floor(poisha / 100) + '.' + String(poisha % 100).padStart(2, '0');
}

export function discountBasisPoints(subtotal, discount) {
  if (
    !Number.isSafeInteger(subtotal) ||
    subtotal <= 0 ||
    !Number.isSafeInteger(discount) ||
    discount < 0 ||
    discount > subtotal
  )
    return null;
  const base = BigInt(subtotal);
  return Number((BigInt(discount) * 10000n + base / 2n) / base);
}

export function checkoutCurrency(poisha) {
  if (poisha === null) return '—';
  const amount = checkoutDecimal(poisha).split('.');
  return '৳' + Number(amount[0]).toLocaleString('en-BD') + '.' + amount[1];
}

export function checkoutQuantity(value) {
  const text = digits(value);
  const quantity = Number(text);
  return /^\d+$/.test(text) && quantity >= 1 && quantity <= maxQuantity ? quantity : null;
}

export function calculateCheckout({
  cart,
  purchase,
  discount,
  percent,
  paid,
  split,
  tenders,
  methods,
}) {
  const lines = cart.map((line) => {
    const quantity = checkoutQuantity(line.qty);
    const unitPrice = purchase ? checkoutPoisha(line.unit_price, { empty: null }) : line.price;
    const lineTotal = quantity * unitPrice;
    const valid =
      quantity !== null &&
      Number.isSafeInteger(unitPrice) &&
      unitPrice >= 0 &&
      !(purchase && line.purchase_unit === 'L' && quantity * 1000 > maxQuantity) &&
      Number.isSafeInteger(lineTotal) &&
      lineTotal <= maxTotalPoisha;
    return { quantity, unitPrice, total: valid ? lineTotal : null };
  });
  if (!cart.length) {
    return {
      lines,
      subtotal: 0,
      discountCents: 0,
      total: 0,
      pay: 0,
      due: 0,
      overpaid: 0,
      payments: [],
      percentText: '0',
    };
  }
  const sum = lines.reduce((subtotal, line) => subtotal + line.total, 0);
  const subtotal =
    lines.some(({ total }) => total === null) || !Number.isSafeInteger(sum) || sum > maxTotalPoisha
      ? null
      : sum;
  const input = purchase ? 0 : checkoutPoisha(discount);
  const discountCents =
    input === null || (percent && (subtotal === null || input > 10_000))
      ? null
      : percent
        ? Number((BigInt(subtotal) * BigInt(input) + 5000n) / 10000n)
        : input;
  const total =
    subtotal === null ||
    discountCents === null ||
    discountCents > subtotal ||
    discountCents > maxInputPoisha
      ? null
      : subtotal - discountCents;
  const parts = split
    ? methods.map(({ value: method, label }) => ({
        method,
        label,
        poisha: checkoutPoisha(tenders[method]),
      }))
    : [];
  const invalidPart = parts.find(({ poisha }) => poisha === null);
  const pay = split
    ? invalidPart
      ? null
      : parts.reduce((sum, part) => sum + part.poisha, 0)
    : String(paid).trim() === ''
      ? total
      : checkoutPoisha(paid);
  const remaining = total === null || pay === null ? null : total - pay;
  const payments = parts
    .filter(({ poisha }) => poisha > 0)
    .map(({ method, poisha }) => ({ method, amount: checkoutDecimal(poisha) }));
  const rate = discountBasisPoints(subtotal, discountCents);
  const percentText = rate === null ? '0' : checkoutDecimal(rate);

  let error = '';
  if (subtotal === null)
    error = purchase ? 'Check the quantities and unit costs.' : 'Enter valid whole quantities.';
  else if (input === null) error = 'Enter a discount with up to two decimal places.';
  else if (percent && input > 10_000) error = 'Discount must be between 0% and 100%.';
  else if (discountCents > subtotal) error = 'Discount cannot exceed the subtotal.';
  else if (total === null) error = 'Discount exceeds the supported amount.';
  else if (invalidPart || pay === null || (!split && pay > maxInputPoisha))
    error =
      'Check ' +
      (invalidPart ? invalidPart.label + ' payment' : 'the paid amount') +
      '. Use up to two decimal places and 10 whole digits.';
  else if (remaining < 0)
    error = 'Payments exceed the total payable by ' + checkoutCurrency(-remaining) + '.';
  return {
    lines,
    subtotal,
    discountCents,
    total,
    pay,
    payments,
    percentText,
    error,
    due: remaining === null ? null : Math.max(remaining, 0),
    overpaid: remaining === null ? 0 : Math.max(-remaining, 0),
  };
}
