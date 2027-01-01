const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { test } = require('node:test');
const { QontoTrigger } = require('../../dist/nodes/Qonto/QontoTrigger.node.js');
const { hasValidSignature } = require('../../dist/nodes/Qonto/webhook/signature.js');

const trigger = new QontoTrigger();
const { checkExists, create, delete: remove } = trigger.webhookMethods.default;
const URL = 'https://n8n.test/webhook/1/webhook';

const wrapError = (status, data) =>
	Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data } });

/** A trigger and the subscriptions that Qonto has. */
function createTrigger({ events = ['transactions.created'], url = URL, subscriptions = [], error } = {}) {
	const qonto = { subscriptions, error };
	const staticData = {};
	const requests = [];
	const values = { events };
	const context = {
		getNode: () => ({ name: 'Trigger', type: 'qontoTrigger', parameters: {} }),
		getNodeParameter: (name, fallback) => values[name] ?? fallback,
		getNodeWebhookUrl: () => url,
		getWorkflowStaticData: () => staticData,
		getCredentials: async () => ({ environment: 'production' }),
		helpers: {
			returnJsonArray: (json) => [{ json }],
			httpRequestWithAuthentication: async (credentialType, { method, url: requestUrl, body }) => {
				const [, id] = requestUrl.split('/v2/webhook_subscriptions')[1].split('/');
				requests.push({ credentialType, request: id ? `${method} ${id}` : method, body });
				if (qonto.error) throw qonto.error;
				const found = qonto.subscriptions.find((subscription) => subscription.id === id);
				if (id && !found) throw wrapError(404, { code: 'not_found', detail: 'Not found' });
				if (method === 'DELETE') {
					qonto.subscriptions = qonto.subscriptions.filter((subscription) => subscription !== found);
					return '';
				}
				if (method === 'POST') {
					const { secret, ...subscription } = { id: `new-${requests.length}`, ...body };
					qonto.subscriptions.push(subscription);
					return { ...subscription, secret };
				}
				return (
					found ?? { subscriptions: qonto.subscriptions, meta: { current_page: 1, total_pages: 1 } }
				);
			},
		},
	};
	/** What n8n does when a workflow is activated. */
	const activate = async () => {
		if (!(await checkExists.call(context))) await create.call(context);
	};

	const receive = async (payload, { secret = staticData.secret, signature } = {}) => {
		const rawBody = Buffer.from(JSON.stringify(payload, null, 2));
		const digest = createHmac('sha256', secret ?? '').update(`1704110400.${rawBody}`).digest('hex');
		const response = { code: 200 };
		const responseObject = {
			status: (code) => {
				response.code = code;
				return responseObject;
			},
			send: () => responseObject,
			end: () => responseObject,
		};
		const result = await trigger.webhook.call({
			...context,
			getRequestObject: () => ({ rawBody }),
			getResponseObject: () => responseObject,
			getHeaderData: () => ({ 'x-qonto-signature': signature ?? `t=1704110400,v1=${digest}` }),
			getBodyData: () => payload,
		});
		return { code: response.code, items: result.workflowData?.[0]?.map(({ json }) => json) ?? null };
	};
	return { activate, context, qonto, receive, requests, staticData, values };
}

const event = (type, name) => ({ id: 'event-1', type, data: { id: '1', ...(name && { event: name }) } });

test('the signature is checked as in the example of Qonto', () => {
	const body = Buffer.from('{"test":"data"}');
	const signature = '56aff06dc227db80d6568a5070f912c601c31f20451745d257cbc0b5dfa93805';
	assert.ok(hasValidSignature(body, `t=1704110400,v1=${signature}`, 'test-secret'));
	assert.ok(hasValidSignature(body, `t=1704110400, v1=${signature}`, 'test-secret'));

	for (const header of [
		undefined,
		'',
		'v1=',
		`v1=${signature}`,
		`t=1704110401,v1=${signature}`,
		`t=1704110400,v1=${signature.slice(2)}`,
		't=1704110400,v1=not-hex',
	]) {
		assert.equal(hasValidSignature(body, header, 'test-secret'), false, String(header));
	}
	assert.equal(hasValidSignature(body, `t=1704110400,v1=${signature}`, 'other'), false);
	assert.equal(hasValidSignature(Buffer.from('{}'), `t=1704110400,v1=${signature}`, 'test-secret'), false);
});

test('an activation subscribes once to each event type with a strong secret', async () => {
	const { activate, requests, staticData } = createTrigger({
		events: ['transactions.updated', 'transactions.created', 'client-invoices'],
	});
	await activate();
	const { credentialType, request, body } = requests.at(-1);
	assert.equal(credentialType, 'qontoOAuth2Api');
	assert.equal(request, 'POST');
	assert.equal(body.callback_url, URL);
	assert.deepEqual(body.types, ['v1/client-invoices', 'v1/transactions']);
	assert.match(body.secret, /^[0-9a-f]{64}$/);
	assert.equal(staticData.secret, body.secret);
	assert.ok(staticData.subscriptionId);
});

test('a restart of n8n keeps the subscription', async () => {
	const { activate, qonto, requests } = createTrigger();
	await activate();
	const { length } = requests;
	await activate();
	assert.equal(requests.length, length + 1);
	assert.equal(qonto.subscriptions.length, 1);
});

test('changed events replace the subscription', async () => {
	const { activate, qonto, staticData, values } = createTrigger();
	await activate();
	const { subscriptionId } = staticData;
	values.events = ['clients.created'];
	await activate();
	assert.equal(qonto.subscriptions.length, 1);
	assert.deepEqual(qonto.subscriptions[0].types, ['v1/clients']);
	assert.notEqual(staticData.subscriptionId, subscriptionId);
});

test('only subscriptions of this trigger are cleaned up', async () => {
	const { activate, qonto } = createTrigger({
		subscriptions: [
			{ id: 'leftover', callback_url: URL, types: ['v1/transactions'] },
			{ id: 'other', callback_url: 'https://other.test/', types: ['v1/transactions'] },
		],
	});
	await activate();
	assert.deepEqual(
		qonto.subscriptions.map(({ callback_url }) => callback_url),
		['https://other.test/', URL],
	);
	assert.equal(qonto.subscriptions[0].id, 'other');
});

test('a subscription that was deleted in Qonto is created again', async () => {
	const { activate, qonto } = createTrigger();
	await activate();
	qonto.subscriptions = [];
	await activate();
	assert.equal(qonto.subscriptions.length, 1);
});

test('a deactivation removes the subscription, even if Qonto has none', async () => {
	const { activate, context, qonto, staticData } = createTrigger();
	await activate();
	assert.equal(await remove.call(context), true);
	assert.deepEqual(qonto.subscriptions, []);
	assert.deepEqual(staticData, {});

	staticData.subscriptionId = 'gone';
	assert.equal(await remove.call(context), true);
	assert.deepEqual(staticData, {});
});

test('a failed deactivation can be completed later', async () => {
	const { activate, context, qonto, staticData } = createTrigger();
	await activate();
	qonto.error = new Error('Qonto is not available');
	assert.equal(await remove.call(context), false);
	assert.ok(staticData.subscriptionId);
});

test('problems with the setup are explained', async () => {
	await assert.rejects(createTrigger({ url: 'http://localhost:5678/webhook' }).activate(), /HTTPS/);
	await assert.rejects(createTrigger({ events: [] }).activate(), /at least one event/);
	const error = wrapError(403, { code: 'forbidden', detail: 'insufficient scopes' });
	await assert.rejects(createTrigger({ error }).activate(), ({ message, description }) => {
		assert.match(message, /insufficient scopes/);
		assert.match(description, /Developer Portal/);
		return true;
	});
});

test('a signed event starts the workflow', async () => {
	const { activate, receive } = createTrigger();
	await activate();
	const payload = event('v1/transactions', 'created');
	assert.deepEqual(await receive(payload), { code: 200, items: [payload] });
});

test('an event without a valid signature is rejected', async () => {
	const { activate, receive, staticData } = createTrigger();
	const payload = event('v1/transactions', 'created');
	const rejected = { code: 401, items: null };
	assert.deepEqual(await receive(payload), rejected);
	await activate();
	assert.deepEqual(await receive(payload, { secret: 'wrong' }), rejected);
	assert.deepEqual(await receive(payload, { signature: 'nonsense' }), rejected);
	delete staticData.secret;
	assert.deepEqual(await receive(payload), rejected);
});

test('events that were not selected are confirmed but ignored', async () => {
	const { activate, receive } = createTrigger({ events: ['transactions.created', 'cards'] });
	await activate();
	const count = async (...args) => {
		const { code, items } = await receive(event(...args));
		assert.equal(code, 200);
		return items?.length ?? 0;
	};
	assert.equal(await count('v1/transactions', 'updated'), 0);
	assert.equal(await count('v1/clients', 'created'), 0);
	assert.equal(await count('v1/transactions', 'transactions.created'), 1);
	assert.equal(await count('v1/transactions', 'transactions.updated'), 0);
	assert.equal(await count('v1/cards', 'locked'), 1);
	assert.equal(await count('v1/transactions'), 1);
});
