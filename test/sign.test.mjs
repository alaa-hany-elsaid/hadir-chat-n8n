import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';

const require = createRequire(import.meta.url);
const { signRequest, verifyWebhook, signedPath } = require('../dist/nodes/HadirChat/sign.js');
const { buildRequest } = require('../dist/nodes/HadirChat/HadirChat.node.js');
const { EVENTS } = require('../dist/nodes/HadirChatTrigger/HadirChatTrigger.node.js');

test('signs the API v1 string', () => {
  const expected = 'sha256=' + createHmac('sha256', 's3cret').update('1700000000.POST./api/v1/hadir/messaging/ping.').digest('hex');
  assert.equal(signRequest('s3cret', '1700000000', 'post', '/api/v1/hadir/messaging/ping', ''), expected);
});

test('signs the path with its query string', () => {
  assert.equal(signedPath('https://app.hadir.chat/api/v1/hadir', '/messaging/inboxes'), '/api/v1/hadir/messaging/inboxes');
  assert.equal(signedPath('https://app.hadir.chat/api/v1/hadir/', 'commerce/events', { limit: 5 }), '/api/v1/hadir/commerce/events?limit=5');
});

test('verifies a webhook and refuses a wrong or stale one', () => {
  const now = 1700000000;
  const body = '{"event":"conversation.created"}';
  const sig = 'sha256=' + createHmac('sha256', 'whsec').update(`${now}.${body}`).digest('hex');
  assert.equal(verifyWebhook('whsec', String(now), sig, body, now), true);
  assert.equal(verifyWebhook('whsec', String(now), sig, body + ' ', now), false);
  assert.equal(verifyWebhook('other', String(now), sig, body, now), false);
  assert.equal(verifyWebhook('whsec', String(now), sig, body, now + 301), false);
});

test('builds the send-message body, template and fallback', () => {
  const p = (values) => (name, fallback) => (name in values ? values[name] : fallback);
  assert.deepEqual(buildRequest('sendMessage', p({ conversationId: 12, text: 'hi' })), ['POST', '/messaging/messages', { conversation_id: 12, text: 'hi' }]);
  const [, , body] = buildRequest('sendMessage', p({ inboxId: 3, to: '+966500000000', templateName: 'order_update', templateLanguage: 'ar', templateParams: '{"1":"A-1"}', fallback: true }));
  assert.deepEqual(body, { inbox_id: 3, to: '+966500000000', template: { name: 'order_update', language: 'ar', processed_params: { 1: 'A-1' } }, fallback: true });
  assert.deepEqual(buildRequest('assign', p({ conversationId: 7 })), ['POST', '/messaging/conversations/7/assignment', { assignee_id: null, team_id: null }]);
});

test('offers no payment or transfer-message operation, and only v1 events', () => {
  for (const op of ['payment', 'transfer', 'transfer_messages']) {
    assert.throws(() => buildRequest(op, () => undefined));
  }
  assert.ok(EVENTS.every((e) => /^(conversation|contact|csat|deal|order|message|task|appointment)\./.test(e.value)));
});

test('finds contacts with the query in the signed path (API 1.3.0)', () => {
  const p = (values) => (name, fallback) => (name in values ? values[name] : fallback);
  assert.deepEqual(buildRequest('findContacts', p({ phone: '+966500000000' })), ['GET', '/messaging/contacts?phone=%2B966500000000', undefined]);
  assert.equal(signedPath('https://app.hadir.chat/api/v1/hadir', '/messaging/contacts?phone=%2B966500000000'), '/api/v1/hadir/messaging/contacts?phone=%2B966500000000');
});

test('the key goes only to Hadir Chat over https', () => {
  const { assertHadirTarget } = require('../dist/nodes/HadirChat/sign.js');
  assert.equal(assertHadirTarget('https://app.hadir.chat/api/v1/hadir', '/messaging/ping').href, 'https://app.hadir.chat/api/v1/hadir/messaging/ping');
  assert.equal(assertHadirTarget(undefined, 'messaging/inboxes').host, 'app.hadir.chat');
  for (const [base, url] of [
    ['https://evil.example', '/messaging/ping'],
    ['http://app.hadir.chat/api/v1/hadir', '/messaging/ping'],
    ['https://app.hadir.chat/api/v1/hadir', 'https://evil.example/x'],
    ['https://app.hadir.chat.evil.example/api/v1/hadir', '/x'],
    ['https://app.hadir.chat', '/other/path'],
    ['https://user:pw@app.hadir.chat/api/v1/hadir', '/x'],
  ]) {
    assert.throws(() => assertHadirTarget(base, url), /only to https:\/\/app\.hadir\.chat/, `${base} ${url}`);
  }
});

test('the credential has no address field to point elsewhere', () => {
  const { HadirChatApi } = require('../dist/credentials/HadirChatApi.credentials.js');
  assert.equal(new HadirChatApi().properties.some((p) => p.name === 'baseUrl'), false);
});
