const assert = require('node:assert/strict');
const { test } = require('node:test');
const { nodes, runNode, wrapError } = require('./helpers');

const IBAN = 'DE89370400440532013000';
const OTHER_IBAN = 'DE02120300000000202051';
const today = () => new Date().toISOString();

const transfer = {
	authentication: 'oAuth2',
	resource: 'transfer',
	operation: 'create',
	bankAccountId: 'account-1',
	payee: 'details',
	payeeName: 'Acme',
	payeeIban: 'DE89 3704 0044 0532 0130 00',
	amount: '12.50',
	reference: 'Invoice 1',
};
const recurring = { ...transfer, resource: 'recurringTransfer', firstDate: '2099-02-01', ends: 'never' };
const internal = {
	authentication: 'logKey',
	resource: 'internalTransfer',
	operation: 'create',
	debitIban: OTHER_IBAN,
	creditIban: IBAN,
	amount: '19',
	reference: 'VAT of invoice 1',
};
const toBulk = (transfers, fields) => ({
	authentication: 'oAuth2',
	resource: 'bulkTransfer',
	operation: 'create',
	bankAccountId: 'account-1',
	transfersSource: 'json',
	transfersJson: transfers,
	...fields,
});
const entry = { name: 'Acme', iban: IBAN, amount: '12.50', reference: 'Invoice 1' };

const earlier = {
	id: 't-1',
	beneficiary_id: 'b-1',
	amount: 12.5,
	amount_cents: 1250,
	reference: 'Invoice 1',
	status: 'settled',
	scheduled_date: '2027-01-01',
	created_at: today(),
};

const page = (key, entries, extra) => ({ [key]: entries, ...extra, meta: { current_page: 1, total_pages: 1 } });

/** Qonto with the given earlier transfers. `fail` is a path that answers with an error. */
function createQonto({ transfers = [], groups, jobs = [], recurringTransfers = [], transactions = [], fail, status = 500 } = {}) {
	let count = 0;
	return ({ path, method, body }) => {
		if (path === fail) throw wrapError(status, [{ code: 'error', detail: 'Broken' }]);
		if (path === 'sepa/beneficiaries/b-1') return { beneficiary: { id: 'b-1', name: 'Acme', iban: IBAN } };
		if (path === 'sepa/beneficiaries/b-2') return { beneficiary: { id: 'b-2', name: 'Other', iban: OTHER_IBAN } };
		if (path === 'sepa/verify_payee') return { match_result: 'MATCH_RESULT_MATCH', proof_token: { token: 'proof' } };
		if (path === 'sepa/bulk_verify_payee') {
			return {
				proof_token: { token: 'proof' },
				requests: body.requests.map(({ id }) => ({ id, response: { match_result: 'MATCH_RESULT_MATCH' } })),
			};
		}
		if (method === 'GET') {
			if (path === 'sepa/transfers') return page('transfers', transfers, groups && { multi_transfers: groups });
			if (path === 'sepa/bulk_transfers') return page('bulk_transfers', jobs);
			if (path === 'sepa/recurring_transfers') return page('recurring_transfers', recurringTransfers);
			if (path === 'transactions') return page('transactions', transactions);
			throw new Error(`Unexpected request ${path}`);
		}
		const id = `new-${++count}`;
		return {
			transfer: { id },
			recurring_transfer: { id },
			internal_transfer: { id },
			bulk_transfer: { id },
		};
	};
}

const PAYMENTS = ['sepa/transfers', 'sepa/bulk_transfers', 'sepa/recurring_transfers', 'internal_transfers'];
const getPayments = (requests) => requests.filter(({ path, method }) => method === 'POST' && PAYMENTS.includes(path));

async function run(parameters, qonto, options) {
	const { requests, output } = await runNode(parameters, {
		version: 3.1,
		respond: typeof qonto === 'function' ? qonto : createQonto(qonto),
		...options,
	});
	return { requests, payments: getPayments(requests), output: output.map(({ json }) => json) };
}

test('a transfer that exists is returned instead of sent again', async () => {
	const { requests, payments, output } = await run(transfer, { transfers: [earlier] });
	assert.equal(payments.length, 0);
	assert.deepEqual(output, [{ ...earlier, duplicate: true }]);
	assert.ok(!requests.some(({ path }) => path === 'sepa/verify_payee'));

	const { qs } = requests.find(({ path }) => path === 'sepa/transfers');
	const daysBack = (Date.now() - Date.parse(qs.scheduled_date_from)) / 86400000;
	assert.ok(daysBack >= 14 && daysBack < 16.1, `looked back ${daysBack} days`);
});

test('a new transfer is sent and says so', async () => {
	const { payments, output } = await run(transfer);
	assert.equal(payments.length, 1);
	assert.deepEqual(output, [{ id: 'new-1', payee_check: 'MATCH', duplicate: false }]);
});

for (const [name, changes] of Object.entries({
	'another amount': { amount_cents: 1251 },
	'another reference': { reference: 'Invoice 2' },
	'another payee': { beneficiary_id: 'b-2' },
	'the status declined': { status: 'declined' },
	'the status canceled': { status: 'canceled' },
})) {
	test(`an earlier transfer with ${name} does not stop a transfer`, async () => {
		const { payments } = await run(transfer, { transfers: [{ ...earlier, ...changes }] });
		assert.equal(payments.length, 1);
	});
}

for (const [name, changes] of Object.entries({
	'that is scheduled': { status: 'pending', scheduled_date: '2099-01-01' },
	'with a status that is not known yet': { status: 'new_status' },
	'with other spaces and capital letters': { reference: ' invoice   1 ' },
})) {
	test(`an earlier transfer ${name} stops a transfer`, async () => {
		const { payments } = await run(transfer, { transfers: [{ ...earlier, ...changes }] });
		assert.equal(payments.length, 0);
	});
}

test('a transfer inside a bulk transfer with one transaction is found', async () => {
	const { payments } = await run(transfer, { groups: [{ id: 'g-1', transfers: [earlier] }] });
	assert.equal(payments.length, 0);
});

test('a duplicate can stop the workflow', async () => {
	const { payments, output } = await run(
		{ ...transfer, duplicateCheck: 'error' },
		{ transfers: [earlier] },
		{ continueOnFail: true },
	);
	assert.equal(payments.length, 0);
	assert.match(output[0].error, /already exists/);
});

for (const fail of ['sepa/transfers', 'sepa/bulk_transfers', 'sepa/beneficiaries/b-1']) {
	test(`nothing is sent if Qonto does not answer ${fail}`, async () => {
		const { payments, output } = await run(
			transfer,
			{ transfers: [earlier], fail, status: 404 },
			{ continueOnFail: true },
		);
		assert.equal(payments.length, 0);
		assert.match(output[0].error, /could not check/);
	});
}

test('nothing is sent while Qonto still creates the transfers of a bulk transfer', async () => {
	const job = { id: 'j-1', pending_count: 3, created_at: today() };
	const { payments } = await run(transfer, { jobs: [job] }, { continueOnFail: true });
	assert.equal(payments.length, 0);
	const old = { ...job, created_at: '2026-01-01T00:00:00Z' };
	assert.equal((await run(transfer, { jobs: [old] })).payments.length, 1);
});

for (const [name, parameters] of Object.entries({ transfer, recurring, internal })) {
	test(`the same ${name} payment is sent once within a run`, async () => {
		const { payments, output } = await run([parameters, parameters, { ...parameters, amount: '7' }]);
		assert.equal(payments.length, 2);
		assert.deepEqual(output.map(({ id, duplicate }) => [id, duplicate]), [
			['new-1', false],
			['new-1', true],
			['new-2', false],
		]);
	});
}

test('after an unclear answer, the same transfer is not sent again within a run', async () => {
	const qonto = createQonto();
	const respond = (request) => {
		if (request.method === 'POST' && request.path === 'sepa/transfers') throw wrapError(504, []);
		return qonto(request);
	};
	const { payments, output } = await run([transfer, transfer], respond, { continueOnFail: true });
	assert.equal(payments.length, 1);
	assert.match(output[1].error, /could not check/);
});

test('after a clear refusal, the same transfer is tried again', async () => {
	const qonto = createQonto();
	const respond = (request) => {
		if (request.method === 'POST' && request.path === 'sepa/transfers') throw wrapError(422, [{ code: 'invalid' }]);
		return qonto(request);
	};
	const { payments } = await run([transfer, transfer], respond, { continueOnFail: true });
	assert.equal(payments.length, 2);
});

test('only a running recurring transfer with the same frequency is a duplicate', async () => {
	const running = { ...earlier, frequency: 'monthly', next_execution_date: '2099-01-01', status: undefined };
	const count = async (changes) =>
		(await run(recurring, { recurringTransfers: [{ ...running, ...changes }] })).payments.length;
	assert.equal(await count({}), 0);
	assert.equal(await count({ next_execution_date: null }), 1);
	assert.equal(await count({ frequency: 'weekly' }), 1);
});

test('an internal transfer is compared with the transactions of the account', async () => {
	const transaction = {
		id: 'x-1',
		amount_cents: 1900,
		reference: 'VAT of invoice 1',
		status: 'completed',
		transfer: { counterparty_account_number: IBAN },
	};
	const { requests, payments } = await run(internal, { transactions: [transaction] });
	assert.equal(payments.length, 0);
	assert.equal(requests[0].qs.iban, OTHER_IBAN);
	assert.deepEqual(requests[0].qs.status, ['pending', 'completed']);

	const other = { ...transaction, transfer: { counterparty_account_number: 'NL91ABNA0417164300' } };
	assert.equal((await run(internal, { transactions: [other] })).payments.length, 1);
	const unknown = { ...transaction, transfer: undefined };
	assert.equal((await run(internal, { transactions: [unknown] })).payments.length, 0);
});

test('a bulk transfer only contains what was not sent before', async () => {
	const list = [entry, { ...entry, reference: 'Invoice 2' }, { ...entry, reference: 'Invoice 2' }];
	const { payments, output } = await run(toBulk(list), { transfers: [earlier] });
	assert.deepEqual(payments[0].body.bulk_transfers.map(({ reference }) => reference), ['Invoice 2']);
	assert.equal(output[0].duplicate, false);
	assert.deepEqual(output[0].duplicates.map(({ position }) => position), [1, 3]);

	const nothing = await run(toBulk([entry]), { transfers: [earlier] });
	assert.equal(nothing.payments.length, 0);
	assert.equal(nothing.output[0].duplicate, true);

	const stopped = await run(
		toBulk(list, { duplicateCheck: 'error' }),
		{ transfers: [earlier] },
		{ continueOnFail: true },
	);
	assert.equal(stopped.payments.length, 0);
});

test('a bulk transfer with one transaction is found by its name, number and total', async () => {
	const group = { id: 'g-1', reference: 'Salaries', transfers_count: 1, failed_transfers_count: 0, amount_cents: 1250 };
	const salaries = toBulk([entry], { isAggregated: true, aggregateReference: 'Salaries' });
	const count = async (changes) => (await run(salaries, { groups: [{ ...group, ...changes }] })).payments.length;
	assert.equal(await count({}), 0);
	assert.equal(await count({ reference: 'Salaries May' }), 1);
	assert.equal(await count({ amount_cents: 99 }), 1);
	assert.equal(await count({ status: 'declined' }), 1);
});

test('two bulk transfers in one run do not wait for each other', async () => {
	let sent = false;
	const qonto = createQonto();
	const respond = (request) => {
		if (request.path === 'sepa/bulk_transfers') {
			if (request.method === 'POST') sent = true;
			else if (sent) return page('bulk_transfers', [{ id: 'new-1', pending_count: 1, created_at: today() }]);
		}
		return qonto(request);
	};
	const { payments } = await run([toBulk([entry]), toBulk([{ ...entry, amount: '3' }, entry])], respond);
	assert.deepEqual(payments.map(({ body }) => body.bulk_transfers.length), [1, 1]);
});

test('saved nodes of version 3 do not look for earlier transfers', async () => {
	const getDefault = (version) =>
		nodes[version].description.properties.find(({ name }) => name === 'duplicateCheck').default;
	assert.equal(getDefault(3), 'off');
	assert.equal(getDefault(3.1), 'skip');
	const { requests, payments, output } = await run([transfer, transfer], { transfers: [earlier] }, { version: 3 });
	assert.equal(requests.length, 4);
	assert.equal(payments.length, 2);
	assert.equal('duplicate' in output[0], false);
});

test('each kind of payment is found with the reference that Qonto stored', async () => {
	const reference = 'Rücklage; Straße 1';
	const stored = { ...earlier, reference: 'Rucklage Strasse 1' };
	const running = { ...stored, frequency: 'monthly', next_execution_date: '2099-01-01', status: undefined };
	const transaction = { ...stored, amount_cents: 1900, status: 'completed' };
	const group = { id: 'g-1', reference: stored.reference, transfers_count: 1, failed_transfers_count: 0, amount_cents: 1250 };
	for (const [parameters, qonto] of [
		[{ ...transfer, reference }, { transfers: [stored] }],
		[{ ...recurring, reference }, { recurringTransfers: [running] }],
		[{ ...internal, reference }, { transactions: [transaction] }],
		[toBulk([{ ...entry, reference }]), { transfers: [stored] }],
		[toBulk([entry], { isAggregated: true, aggregateReference: reference }), { groups: [group] }],
	]) {
		assert.equal((await run(parameters, qonto)).payments.length, 0, parameters.resource);
	}
});

test('references that Qonto stores in the same way are sent once within a run', async () => {
	const { payments } = await run([{ ...transfer, reference: 'Rücklage' }, { ...transfer, reference: 'Rucklage' }]);
	assert.equal(payments.length, 1);
	const list = [{ ...entry, reference: 'Rücklage' }, { ...entry, reference: 'Rucklage*' }];
	assert.equal((await run(toBulk(list))).payments[0].body.bulk_transfers.length, 1);
});
