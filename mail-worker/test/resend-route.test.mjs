import test from 'node:test';
import assert from 'node:assert/strict';
import { Resend } from 'resend';
import { resolveResendRoute } from '../src/lib/resend-route.js';

const env = { RESEND_RELAY_DOMAIN: 'Relay.Example.org ', RESEND_RELAY_KEY: 'test-only' };
const mailbox = 'alice+test@example.com';

test('unconfigured deployments retain per-domain delivery', () => {
	assert.deepEqual(resolveResendRoute({}, mailbox, 'Alice', 'local'), {
		token: 'local', sender: { from: 'Alice <alice+test@example.com>' }
	});
});

test('incomplete or malformed relay settings never fall back to unrelated keys', () => {
	for (const config of [
		{ RESEND_RELAY_DOMAIN: 'relay.example.org' },
		{ RESEND_RELAY_KEY: 'test-only' },
		{ ...env, RESEND_RELAY_DOMAIN: 'bad..org' },
		{ ...env, RESEND_RELAY_DOMAIN: 'bad@example.org' }
	]) assert.equal(resolveResendRoute(config, mailbox, 'Alice', 'local'), null);
});

test('addresses are derived from the original mailbox, including aliases', () => {
	const { token, sender } = resolveResendRoute(env, mailbox, 'Alice, Team', 'local');
	assert.equal(token, env.RESEND_RELAY_KEY);
	assert.deepEqual(sender, {
		from: '"Alice, Team" <alice+test@relay.example.org>', replyTo: mailbox
	});
	assert.equal(resolveResendRoute(env, 'a@b@example.org', 'A'), null);
	assert.doesNotMatch(resolveResendRoute(env, mailbox, 'Alice\r\nBcc: <bad>').sender.from, /[\r\n]/);
});

test('Resend serializes Reply-To for both individual and batch messages', async t => {
	const requests = [];
	t.mock.method(globalThis, 'fetch', async (url, options) => {
		requests.push(JSON.parse(options.body));
		return Response.json({ id: 'mock' });
	});
	const client = new Resend(env.RESEND_RELAY_KEY);
	const messages = [mailbox, 'bob@example.net'].map(account => ({
		...resolveResendRoute(env, account, 'Test').sender,
		to: ['recipient@example.org'], subject: 'Test', text: 'Test'
	}));
	await client.emails.send(messages[0]);
	await client.batch.send(messages, { batchValidation: 'strict' });
	assert.equal(requests.length, 2);
	assert.equal(requests[0].reply_to, mailbox);
	assert.equal(requests[1][0].reply_to, mailbox);
	assert.equal(requests[1][1].reply_to, 'bob@example.net');
	assert.equal(requests[1][1].from, '"Test" <bob@relay.example.org>');
});
