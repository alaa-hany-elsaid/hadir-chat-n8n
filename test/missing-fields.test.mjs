import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, explainRefusal } from '../dist/nodes/HadirChat/HadirChat.node.js';

// 0.2.1 (Session 4, 2026-12-31): an AI agent that leaves a field out gives undefined; it must never become the text
// "undefined" (or "null", or NaN) in what Hadir Chat receives.
// What n8n hands the node for a field an AI agent left out: undefined, whatever the field's default.
const agent = (given) => (name) => (name in given ? given[name] : undefined);
const noWord = (body) => assert.doesNotMatch(JSON.stringify(body ?? {}), /undefined|null|NaN/, JSON.stringify(body));

test('send message refuses an empty text with no template, instead of sending "undefined"', () => {
  assert.throws(() => buildRequest('sendMessage', agent({ conversationId: 121 })), /Text or a template is required/);
  assert.throws(() => buildRequest('sendMessage', agent({ conversationId: 121, text: '   ' })), /Text or a template is required/);
  const [, , body] = buildRequest('sendMessage', agent({ conversationId: 121, text: 'مرحبا' }));
  assert.deepEqual(body, { conversation_id: 121, text: 'مرحبا' });
});

test('a template without text is sent, with no stray fields', () => {
  const [, , body] = buildRequest('sendMessage', agent({ to: '+966500000000', inboxId: 3, templateName: 'order_update' }));
  assert.equal(body.template.name, 'order_update');
  assert.equal(body.template.language, 'ar');
  noWord(body);
});

test('contacts, deals and tasks drop missing fields instead of sending "undefined"', () => {
  for (const [op, given] of [['upsertContact', { name: 'Sara' }], ['createDeal', { title: 'Plan' }], ['createTask', { title: 'Call' }]]) {
    const [, , body] = buildRequest(op, agent(given));
    noWord(body);
    assert.deepEqual(Object.keys(body), ['name' in given ? 'name' : 'title'], op);
  }
});

test('find contacts and conversation paths never carry "undefined" or NaN', () => {
  const [, path] = buildRequest('findContacts', agent({ email: 'sara@example.com' }));
  assert.equal(path, '/messaging/contacts?email=sara%40example.com');
  const [, labelsPath] = buildRequest('labels', agent({ conversationId: 'not a number' }));
  assert.equal(labelsPath, '/messaging/conversations/0/labels');
});

// API 1.5.0 template media (held until 1.5.0 is live).
test('template variables and the media link go to processed_params', () => {
  const [, , body] = buildRequest('sendMessage', agent({ conversationId: 121, templateName: 'invoice_ready', templateParams: '{}',
    templateVariables: { variable: [{ number: '1', value: 'Sara' }, { number: '2', value: 1001 }, { number: '3', value: '' }] },
    templateMediaUrl: 'https://example.com/invoice-1001.pdf', templateMediaName: 'invoice-1001.pdf' }));
  assert.deepEqual(body.template.processed_params, { body: { 1: 'Sara', 2: '1001' }, header: { media_url: 'https://example.com/invoice-1001.pdf', media_name: 'invoice-1001.pdf' } });
  assert.equal(body.text, undefined);
});

test('a media link that is not https is refused before anything is sent', () => {
  assert.throws(() => buildRequest('sendMessage', agent({ templateName: 't', templateParams: '{}', templateMediaUrl: 'http://example.com/a.pdf' })), /https/);
});

// API 1.5.0 sending safety: marketing_held and opted_out in plain words.
test('marketing_held names the wait, from the header or the details', () => {
	const r = explainRefusal({ response: { status: 429, headers: { 'retry-after': '3600' }, data: { error: { code: 'marketing_held' }, details: { retry_after_seconds: 3600 } } } });
	assert.equal(r.code, 'marketing_held');
	assert.equal(r.retryAfterSeconds, 3600);
	assert.match(r.description, /in 3600 seconds/);
	const d = explainRefusal({ cause: { response: { status: 429, data: JSON.stringify({ error: { code: 'marketing_held' }, details: { retry_after_seconds: 90 } }) } } });
	assert.equal(d.retryAfterSeconds, 90);
});

test('opted_out says retrying will not help', () => {
	const r = explainRefusal({ httpCode: '422', response: { data: { error: { code: 'opted_out' }, details: { list: 'marketing' } } } });
	assert.equal(r.code, 'opted_out');
	assert.match(r.description, /will not help/);
});

test('other errors are left alone', () => {
	assert.equal(explainRefusal({ response: { status: 429, data: { error: { code: 'rate_limited' } } } }), undefined);
	assert.equal(explainRefusal({ response: { status: 422, data: { error: { code: 'validation_failed' } } } }), undefined);
	assert.equal(explainRefusal(new Error('network')), undefined);
});
