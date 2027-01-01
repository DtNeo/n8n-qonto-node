const assert = require('node:assert/strict');
const { afterEach, beforeEach, mock, test } = require('node:test');
const { QontoPollingTrigger } = require('../../dist/nodes/Qonto/QontoPollingTrigger.node.js');

const trigger = new QontoPollingTrigger();
const MINUTE = 60 * 1000;
const START = Date.parse('2026-12-31T22:50:00.000Z');
const at = (minutes) => new Date(START + minutes * MINUTE).toISOString();

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: START }));
afterEach(() => mock.timers.reset());

/** A workflow with the trigger. `transactions` is what Qonto currently knows. */
function createWorkflow(parameters, transactions = []) {
	const staticData = {};
	const requests = [];
	const qonto = { transactions, invoices: [], error: undefined };
	const values = {
		authentication: 'logKey',
		bankAccountIds: ['account-1'],
		side: '',
		statuses: ['completed'],
		includes: [],
		...parameters,
	};

	const poll = async (mode = 'trigger') => {
		const result = await trigger.poll.call({
			getMode: () => mode,
			getNode: () => ({ name: 'Trigger', type: 'qontoPollingTrigger', parameters: {} }),
			getNodeParameter: (name, fallback) => values[name] ?? fallback,
			getWorkflowStaticData: () => staticData,
			getCredentials: async () => ({}),
			helpers: {
				returnJsonArray: (data) => data.map((json) => ({ json })),
				httpRequestWithAuthentication: async (_, { url, qs }) => {
					const path = url.split('/v2/')[1];
					requests.push({ path, qs });
					if (qonto.error) throw qonto.error;
					if (path === 'bank_accounts') {
						return {
							bank_accounts: [
								{ id: 'account-1', status: 'active' },
								{ id: 'account-2', status: 'closed' },
							],
						};
					}
					if (path === 'supplier_invoices') {
						return { supplier_invoices: qonto.invoices, meta: { current_page: 1, total_pages: 1 } };
					}
					if (path in (qonto.lists ?? {})) {
						return { [path]: qonto.lists[path], meta: { current_page: 1, total_pages: 1 } };
					}
					const found = qonto.transactions.filter(
						({ updated_at, status }) =>
							qs.status.includes(status) &&
							(!qs.updated_at_from || Date.parse(updated_at) >= Date.parse(qs.updated_at_from)),
					);
					return { transactions: found, meta: { current_page: 1, total_pages: 1 } };
				},
			},
		});
		return result ? result[0].map(({ json }) => json) : null;
	};
	const wait = (minutes) => mock.timers.setTime(Date.now() + minutes * MINUTE);
	return { poll, qonto, requests, staticData, values, wait };
}

const transaction = (id, minutes, overrides) => ({
	id,
	status: 'completed',
	created_at: at(minutes),
	settled_at: at(minutes),
	updated_at: at(minutes),
	...overrides,
});
const ids = (entries) => entries?.map(({ id }) => id) ?? null;

test('existing transactions do not start the workflow when it is activated', async () => {
	const { poll, wait } = createWorkflow({ event: 'transactionCreated' }, [transaction('old', -1)]);
	assert.equal(await poll(), null);
	wait(5);
	assert.equal(await poll(), null);
});

test('a new transaction is reported once, even if it changes later', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();

	qonto.transactions = [transaction('new', 3)];
	wait(5);
	assert.deepEqual(ids(await poll()), ['new']);
	wait(5);
	assert.equal(await poll(), null);

	qonto.transactions[0].updated_at = at(12);
	wait(5);
	assert.equal(await poll(), null);
});

test('a change to an old transaction does not make it new', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	qonto.transactions = [transaction('old', -5000, { updated_at: at(3) })];
	wait(5);
	assert.equal(await poll(), null);
});

test('a card payment is reported when it is completed after some days', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	qonto.transactions = [transaction('card', 3, { status: 'pending', settled_at: null })];
	wait(5);
	assert.equal(await poll(), null);

	const days = 3 * 24 * 60;
	qonto.transactions = [
		transaction('card', 3, { settled_at: at(days), updated_at: at(days) }),
	];
	wait(days);
	assert.deepEqual(ids(await poll()), ['card']);
});

test('nothing is missed around midnight', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	qonto.transactions = [transaction('before', 9.9), transaction('after', 10.1)];
	wait(25);
	assert.deepEqual(ids(await poll()), ['before', 'after']);
});

test('a change that Qonto shows late is still found', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	wait(10);
	await poll();
	qonto.transactions = [transaction('late', 8)];
	wait(10);
	assert.deepEqual(ids(await poll()), ['late']);
});

test('a failed poll is made up for by the next one', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	qonto.transactions = [transaction('new', 3)];
	qonto.error = new Error('Qonto is not available');
	wait(60);
	await assert.rejects(poll(), /not available/);
	qonto.error = undefined;
	wait(60);
	assert.deepEqual(ids(await poll()), ['new']);
});

test('every change is reported once by the update event', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'transactionUpdated' });
	await poll();
	qonto.transactions = [transaction('a', -5000, { updated_at: at(3) })];
	wait(5);
	assert.deepEqual(ids(await poll()), ['a']);
	wait(1);
	assert.equal(await poll(), null);
	qonto.transactions[0].updated_at = at(7);
	wait(5);
	assert.deepEqual(ids(await poll()), ['a']);
});

test('only new attachments are reported, together with their transaction', async () => {
	const { poll, qonto, requests, wait } = createWorkflow({ event: 'attachmentAdded' });
	await poll();
	qonto.transactions = [
		transaction('t', -5000, {
			updated_at: at(3),
			attachments: [
				{ id: 'old', created_at: at(-4000), url: 'https://files.test/old' },
				{ id: 'new', created_at: at(3), url: 'https://files.test/new' },
			],
		}),
	];
	wait(5);
	const entries = await poll();
	assert.deepEqual(ids(entries), ['new']);
	assert.equal(entries[0].url, 'https://files.test/new');
	assert.equal(entries[0].transaction.id, 't');
	assert.equal(entries[0].transaction.attachments, undefined);
	assert.deepEqual(requests.at(-1).qs.includes, ['attachments']);
	wait(5);
	assert.equal(await poll(), null);
});

test('supplier invoices are reported when they arrive and when they change', async () => {
	const created = createWorkflow({ event: 'supplierInvoiceCreated', includeCreditNotes: false });
	const updated = createWorkflow({ event: 'supplierInvoiceUpdated' });
	await created.poll();
	await updated.poll();

	const invoice = { id: 'invoice', created_at: at(2), updated_at: at(2) };
	created.qonto.invoices = [invoice];
	updated.qonto.invoices = [invoice];
	created.wait(5);
	assert.deepEqual(ids(await created.poll()), ['invoice']);
	assert.deepEqual(ids(await updated.poll()), ['invoice']);
	assert.deepEqual(created.requests.at(-1).qs.filter, {
		created_at_from: at(-5),
		exclude_credit_notes: true,
	});
	assert.deepEqual(updated.requests.at(-1).qs.filter, { updated_at_from: at(-5) });

	invoice.updated_at = at(7);
	created.wait(5);
	assert.equal(await created.poll(), null);
	assert.deepEqual(ids(await updated.poll()), ['invoice']);
});

test('client invoices are reported when they are created and when they change', async () => {
	const created = createWorkflow({ event: 'clientInvoiceCreated' });
	const updated = createWorkflow({ event: 'clientInvoiceUpdated', includeImported: true });
	await created.poll();
	await updated.poll();

	const invoice = { id: 'invoice', created_at: at(2), updated_at: at(2) };
	created.qonto.lists = updated.qonto.lists = { client_invoices: [invoice] };
	created.wait(5);
	assert.deepEqual(ids(await created.poll()), ['invoice']);
	assert.deepEqual(ids(await updated.poll()), ['invoice']);
	const { filter, exclude_imported, sort_by } = updated.requests.at(-1).qs;
	assert.deepEqual(filter, { updated_at_from: at(-5) });
	assert.equal(exclude_imported, false);
	assert.equal(sort_by, 'created_at:asc');

	invoice.updated_at = at(7);
	created.wait(5);
	assert.equal(await created.poll(), null);
	assert.deepEqual(ids(await updated.poll()), ['invoice']);
});

test('a new request is reported once', async () => {
	const { poll, qonto, requests, wait } = createWorkflow({
		event: 'requestCreated',
		requestTypes: ['transfer'],
	});
	await poll();
	qonto.lists = { requests: [{ id: 'request', created_at: at(2) }] };
	wait(5);
	assert.deepEqual(ids(await poll()), ['request']);
	assert.equal(requests.at(-1).qs.created_at_from, at(-5));
	assert.deepEqual(requests.at(-1).qs.request_type, ['transfer']);
	wait(5);
	assert.equal(await poll(), null);
});

test('only statements that did not exist on activation are reported', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'statementCreated' });
	qonto.lists = { statements: [{ id: 'november', period: '11-2026' }] };
	assert.equal(await poll(), null);
	wait(5);
	assert.equal(await poll(), null);

	qonto.lists.statements.unshift({ id: 'december', period: '12-2026' });
	wait(5);
	assert.deepEqual(ids(await poll()), ['december']);

	// Both stay listed for much longer than the trigger remembers other entries
	for (let month = 0; month < 30; month++) {
		wait(30 * 24 * 60);
		assert.equal(await poll(), null);
	}
});

test('a failed activation does not report old statements later', async () => {
	const { poll, qonto, wait } = createWorkflow({ event: 'statementCreated' });
	qonto.lists = { statements: [{ id: 'november' }] };
	qonto.error = new Error('Qonto is not available');
	await assert.rejects(poll(), /not available/);
	qonto.error = undefined;
	wait(5);
	assert.equal(await poll(), null);
});

test('all active accounts are used if none is selected', async () => {
	const { poll, requests, wait } = createWorkflow({ event: 'transactionCreated', bankAccountIds: [] });
	await poll();
	wait(5);
	await poll();
	assert.deepEqual(
		requests.filter(({ path }) => path === 'transactions').map(({ qs }) => qs.bank_account_id),
		['account-1'],
	);
});

test('changed filters start from now instead of reporting old entries', async () => {
	const { poll, qonto, values, wait } = createWorkflow({ event: 'transactionCreated' });
	await poll();
	qonto.transactions = [transaction('pending', 3, { status: 'pending' })];
	wait(5);
	await poll();
	values.statuses = ['pending', 'completed'];
	assert.equal(await poll(), null);
	wait(5);
	assert.equal(await poll(), null);
});

test('known entries are forgotten after the memory of the event', async () => {
	const { poll, qonto, staticData, wait } = createWorkflow({ event: 'transactionUpdated' });
	await poll();
	qonto.transactions = [transaction('a', 3)];
	wait(5);
	await poll();
	assert.equal(Object.keys(staticData.state.known).length, 1);
	wait(2 * 24 * 60);
	await poll();
	assert.deepEqual(staticData.state.known, {});
});

test('a test in the editor returns recent entries and changes nothing', async () => {
	const { poll, requests, staticData } = createWorkflow({ event: 'transactionCreated' }, [
		transaction('a', -1),
		transaction('b', -2),
		transaction('c', -3),
		transaction('d', -4),
	]);
	assert.deepEqual(ids(await poll('manual')), ['a', 'b', 'c']);
	assert.equal(requests[0].qs.sort_by, 'updated_at:desc');
	assert.deepEqual(staticData, {});
});

test('each event shows its own fields', () => {
	const shown = (event) =>
		trigger.description.properties
			.filter(({ displayOptions }) => displayOptions?.show?.event?.includes(event))
			.map(({ name }) => name);
	assert.deepEqual(shown('attachmentAdded'), ['bankAccountIds', 'side']);
	assert.deepEqual(shown('transactionCreated'), ['bankAccountIds', 'side', 'statuses', 'includes']);
});
