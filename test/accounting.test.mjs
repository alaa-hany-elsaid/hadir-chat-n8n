import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAccountingRequest, plainAccountingError } from '../dist/nodes/HadirChatAccounting/HadirChatAccounting.node.js';
import { collect, cursorOf, ACCOUNTING_EVENTS } from '../dist/nodes/HadirChatAccountingTrigger/HadirChatAccountingTrigger.node.js';

const params = (o) => (name, fallback) => (name in o ? o[name] : fallback);

test('reads go to /accounting with the system\'s own ids encoded', () => {
  assert.deepEqual(buildAccountingRequest('listConnections', params({})), ['GET', '/accounting/connections', undefined]);
  assert.deepEqual(buildAccountingRequest('findAccountingCustomers', params({ connectionId: 7, findBy: 'phone', findValue: '+966500000009' })),
    ['GET', '/accounting/connections/7/customers?phone=%2B966500000009', undefined]);
  assert.equal(buildAccountingRequest('getInvoice', params({ connectionId: 7, invoiceId: 'ACC-SINV-2026-00013' }))[1], '/accounting/connections/7/invoices/ACC-SINV-2026-00013');
  assert.equal(buildAccountingRequest('getInvoice', params({ connectionId: 7, invoiceId: 'SINV/2026/0001' }))[1], '/accounting/connections/7/invoices/SINV%2F2026%2F0001');
  // The engine's invalid_id rule, before any call: no / \\ ? # %, no control characters, at most 140.
  for (const bad of ['/INV/1', 'INV/', 'a//b', 'a/../b', 'a?b', '50%', 'a#b', 'a\\b', 'a\nb', 'x'.repeat(141), '']) {
    assert.throws(() => buildAccountingRequest('getInvoice', params({ connectionId: 7, invoiceId: bad })), /not one this accounting system uses/);
  }
  assert.equal(buildAccountingRequest('listInvoices', params({ connectionId: 7, customerId: '66', filters: { status: 'overdue', page: 2 } }))[1],
    '/accounting/connections/7/customers/66/invoices?status=overdue&page=2');
  assert.equal(buildAccountingRequest('listPayments', params({ connectionId: 7, customerId: '66', filters: {} }))[1], '/accounting/connections/7/customers/66/payments');
});

test('a payment needs its own idempotency key and sends minor units in the invoice currency', () => {
  assert.throws(() => buildAccountingRequest('recordPayment', params({ connectionId: 7, invoiceId: '1', amountMinor: 100, currency: 'sar' })), /Idempotency Key/);
  const [method, url, body] = buildAccountingRequest('recordPayment', params({ connectionId: 7, invoiceId: '881', amountMinor: 35000, currency: 'sar', idempotencyKey: 'bank-FT1', additionalFields: { reference: 'FT1' } }));
  assert.equal(method, 'POST');
  assert.equal(url, '/accounting/connections/7/invoices/881/payments');
  assert.deepEqual(body, { amount_minor: 35000, currency: 'SAR', reference: 'FT1' });
});

test('refusals read as plain sentences, writes say Odoo and ERPNext only', () => {
  assert.match(plainAccountingError({ cause: { error_code: 'write_not_supported' } }), /Odoo and ERPNext only/);
  assert.match(plainAccountingError({ message: '503 system_unavailable' }), /same Idempotency Key/);
  assert.match(plainAccountingError({ description: 'payment_refused' }), /nothing was written/);
  assert.equal(plainAccountingError({ message: 'something else' }), undefined);
});

test('the trigger reads the feed to its end and resumes after the last event, never repeating one', async () => {
  const pages = { undefined: { events: [{ id: 'evt_1', event: 'invoice.paid' }, { id: 'evt_2', event: 'payment.recorded' }], next_after: 2 },
                  2: { events: [{ id: 'evt_3', event: 'invoice.created' }], next_after: null } };
  const seen = [];
  const read = async (after) => { seen.push(after); return pages[String(after)] ?? { events: [], next_after: null }; };
  const first = await collect(read, undefined);
  assert.deepEqual(first.events.map((e) => e.id), ['evt_1', 'evt_2', 'evt_3']);
  assert.equal(first.after, 3, 'resumes after evt_3');
  const again = await collect(read, first.after);
  assert.deepEqual(again.events, []);
  assert.equal(again.after, 3);
  assert.ok(ACCOUNTING_EVENTS.some((e) => e.value === 'credit_note.created'));
  assert.ok(['einvoice.accepted', 'einvoice.rejected'].every((n) => ACCOUNTING_EVENTS.some((e) => e.value === n)));
});

test('refusals name their reason; a reused key with another payment says so', () => {
  assert.match(plainAccountingError({ description: '{"error":{"code":"payment_refused","details":{"reason":"invalid_amount"}}}' }), /Reason: invalid_amount\./);
  assert.match(plainAccountingError({ message: 'idempotency_mismatch' }), /already used for a different payment/);
  assert.match(plainAccountingError({ message: 'invalid_id' }), /digits; ERPNext uses the document name/);
});

test('more than the open amount names it', () => {
  const m = plainAccountingError({ description: '{"error":{"code":"payment_refused","details":{"reason":"amount_exceeds_due","amount_due":{"minor":7222,"currency":"USD","amount":"72.22"}}}}' });
  assert.match(m, /more than the invoice's open amount \(72\.22 USD\)/);
});

test('without a cursor the trigger reads the newest events; the cursor is the last id', () => {
  assert.equal(cursorOf([{ id: 'evt_3' }, { id: 'evt_9' }]), 9);
  assert.equal(cursorOf([]), undefined);
});
