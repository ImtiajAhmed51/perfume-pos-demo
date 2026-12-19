import { bdt, date, tenderMethods, qty } from './ui';
import { drawBarcode } from './barcode';
import { discountBasisPoints } from './checkout-numbers.mjs';

const receiptStyles = `
  @page { margin: 3mm; }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; color: #111; background: #fff; }
  main {
    width: 100%; margin: 0 auto;
    font: 12px/1.4 system-ui, 'Noto Sans Bengali', sans-serif;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  main.narrow { font-size: 11px; }
  h1, h2, p, dl, dd, ul { margin: 0; }
  .store { text-align: center; padding-bottom: 10px; }
  .store h1 { font-size: 1.55em; line-height: 1.18; font-weight: 750; }
  .store p { margin-top: 3px; white-space: pre-line; }
  .reference { border-top: 1px solid #111; padding: 7px 0; }
  .reference h2 { font-size: .92em; font-weight: 750; letter-spacing: .055em; }
  html[lang=bn] .reference h2 { letter-spacing: 0; }
  .reference-id { font-size: 1.3em; font-weight: 750; }
  .status { font-size: .82em; font-weight: 650; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 6px; }
  .value { max-width: 16ch; text-align: right; }
  .details .row { margin-top: 2px; }
  .details .value { max-width: 23ch; }
  .items { margin-top: 2px; }
  .items-heading {
    border-block: 1px solid #111; padding-block: 4px;
    font-size: .87em; font-weight: 750;
  }
  ul { list-style: none; padding: 0; }
  .item { padding-block: 6px; border-bottom: 1px dotted #777; break-inside: avoid; }
  .item-name, .item-total { font-weight: 700; }
  .item-quantity { margin-top: 2px; font-size: .92em; }
  .totals { margin-top: 7px; break-inside: avoid; }
  .totals .row { padding-block: 2px; }
  .totals .discount { font-weight: 600; }
  .totals .total {
    padding-block: 5px; margin-block: 4px; border-block: 1px solid #111;
    font-size: 1.27em; font-weight: 800;
  }
  .totals .method { font-size: .9em; padding-inline-start: 7px; }
  .totals .outstanding { font-weight: 750; }
  footer { margin-top: 10px; border-top: 1px dashed #777; padding-top: 8px; break-inside: avoid; }
  footer p { text-align: center; white-space: pre-line; }
  .barcode { margin: 0 auto 8px; text-align: center; }
  .barcode svg { display: block; width: 42mm; max-width: 100%; height: auto; margin: 0 auto; }
  .barcode figcaption { font-size: .85em; letter-spacing: .07em; margin-top: 3px; }
  @media screen {
    body { background: #f3f5f4; padding: 23px 20px 28px; }
    main { background: #fff; box-shadow: 0 0 0 12px #fff, 0 6px 20px 13px #1e30291a; }
  }
`;

const bengaliMethods = {
  CASH: 'নগদ',
  BANK: 'ব্যাংক',
  MOBILE: 'মোবাইল ওয়ালেট',
  CARD: 'কার্ড',
  BKASH: 'বিকাশ',
};

export function printReceipt(invoice, reference) {
  const { store, party_name, party_phone, paid } = invoice.receipt ?? invoice;
  const returned = !invoice.receipt && invoice.status === 'RETURNED';
  const bangla = store?.receipt_language === 'bn';
  const narrow = store?.receipt_width === '58';
  const label = (english, bengali) => (bangla ? bengali : english);
  const money = (amount) =>
    bangla
      ? '৳' +
        (Number(amount) / 100).toLocaleString('bn-BD', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : bdt(amount);
  const receiptDate = bangla
    ? new Intl.DateTimeFormat('bn-BD', {
        timeZone: 'Asia/Dhaka',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(
        new Date(
          invoice.created_at.replace(' ', 'T') + (invoice.created_at.includes('Z') ? '' : 'Z'),
        ),
      )
    : date(invoice.created_at);
  const title = invoice.is_opening
    ? label('OPENING BALANCE', 'প্রারম্ভিক ব্যালান্স')
    : invoice.type === 'SALE'
      ? label('SALES RECEIPT', 'বিক্রয় রসিদ')
      : label('PURCHASE RECEIPT', 'ক্রয় রসিদ');

  const popup = window.open('', '_blank', 'width=540,height=680');
  if (!popup) return;
  const doc = popup.document;
  doc.title = reference;
  doc.documentElement.lang = bangla ? 'bn' : 'en';

  function add(parent, tag, text, className) {
    const element = doc.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function detail(list, name, value, className = '') {
    const row = add(list, 'div', undefined, 'row ' + className);
    add(row, 'dt', name);
    add(row, 'dd', value, 'value');
  }

  add(doc.head, 'style', receiptStyles);
  const receipt = add(doc.body, 'main', undefined, narrow ? 'narrow' : '');
  receipt.style.maxWidth = narrow ? '50mm' : '72mm';

  const storeHeader = add(receipt, 'header', undefined, 'store');
  add(storeHeader, 'h1', store?.name || label('Perfume Store', 'পারফিউম স্টোর'));
  if (store?.address) add(storeHeader, 'p', store.address);
  if (store?.phone) add(storeHeader, 'p', store.phone);

  const heading = add(receipt, 'section', undefined, 'reference');
  add(heading, 'h2', title);
  const referenceRow = add(heading, 'div', undefined, 'row');
  add(referenceRow, 'strong', reference, 'reference-id');
  add(
    referenceRow,
    'span',
    returned ? label('RETURNED', 'ফেরত') : label('POSTED', 'নথিভুক্ত'),
    'status',
  );
  const details = add(heading, 'dl', undefined, 'details');
  detail(details, label('Date', 'তারিখ'), receiptDate);
  const partyLabel =
    invoice.type === 'SALE' ? label('Customer', 'ক্রেতা') : label('Supplier', 'সরবরাহকারী');
  detail(
    details,
    partyLabel,
    party_name || (invoice.type === 'SALE' ? label('Walk-in', 'সাধারণ ক্রেতা') : '—'),
  );
  if (party_phone) detail(details, label('Phone', 'ফোন'), party_phone);

  if (invoice.lines.length) {
    const items = add(receipt, 'section', undefined, 'items');
    const itemHeader = add(items, 'div', undefined, 'row items-heading');
    add(itemHeader, 'span', label('Item', 'পণ্য'));
    add(itemHeader, 'span', label('Amount', 'মূল্য'), 'value');
    const list = add(items, 'ul');
    for (const line of invoice.lines) {
      const item = add(list, 'li', undefined, 'item');
      const row = add(item, 'div', undefined, 'row');
      add(row, 'span', line.name, 'item-name');
      add(row, 'span', money(line.total), 'value item-total');
      const quantity = bangla ? Number(line.qty).toLocaleString('bn-BD') : qty(line.qty);
      const unit = line.unit ? ' ' + line.unit : '';
      add(item, 'div', quantity + unit + ' × ' + money(line.unit_price), 'item-quantity');
    }
  }

  const totals = add(receipt, 'dl', undefined, 'totals');
  detail(totals, label('Subtotal', 'উপমোট'), money(invoice.subtotal));
  const discount = Number(invoice.discount);
  const rate = discountBasisPoints(Number(invoice.subtotal), discount);
  let discountLabel = label('Discount', 'ছাড়');
  if (discount > 0 && rate !== null) {
    const percentage = new Intl.NumberFormat(bangla ? 'bn-BD' : 'en-BD', {
      style: 'percent',
      maximumFractionDigits: 2,
    }).format((rate || 1) / 10000);
    discountLabel += ' (' + (rate === 0 ? '<' : '') + percentage + ')';
  }
  detail(totals, discountLabel, money(discount), 'discount');
  detail(totals, label('Total', 'মোট'), money(invoice.total), 'total');
  detail(totals, label('Paid', 'পরিশোধিত'), money(paid));
  for (const part of invoice.receipt?.payments ?? []) {
    const method = tenderMethods.find((entry) => entry.value === part.method)?.label ?? part.method;
    detail(
      totals,
      bangla ? (bengaliMethods[part.method] ?? method) : method,
      money(part.amount),
      'method',
    );
  }
  const due = returned ? 0 : invoice.total - paid;
  detail(totals, label('Due', 'বকেয়া'), money(due), due > 0 ? 'outstanding' : '');

  const footer = add(receipt, 'footer');
  const barcode = drawBarcode(doc, reference);
  if (barcode) {
    const figure = add(footer, 'figure', undefined, 'barcode');
    figure.append(barcode);
    add(figure, 'figcaption', reference);
  }
  add(footer, 'p', store?.receipt_note || label('Thank you.', 'ধন্যবাদ।'));
  popup.print();
}
