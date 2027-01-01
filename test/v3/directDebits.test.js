const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode, wrapError } = require('./helpers');

const parameters = {
	authentication: 'oAuth2',
	resource: 'directDebit',
	operation: 'create',
	clientId: 'c-1',
	mandateId: 'm-1',
	bankAccountId: 'account-1',
	amount: '250.00',
	firstDate: '2099-01-15',
	reference: 'INV-1',
};
const earlier = {
	id: 'd-0',
	direct_debit_mandate_id: 'm-1',
	amount: { value: '250.00', currency: 'EUR' },
	reference: 'INV-1',
	status: 'scheduled',
	schedule_type: 'one_off',
	initial_collection_date: '2099-01-15',
	created_at: '2026-01-01T00:00:00Z',
};

const list = (key, entries) => ({ [key]: entries, meta: { current_page: 1, total_pages: 1 } });

const createQonto = ({ directDebits = [], collections = [], mandates = ['m-1', 'm-2'], fail } = {}) => ({ path, method }) => {
	if (path === fail) throw wrapError(403, [{ code: 'forbidden', detail: 'Missing scope' }]);
	if (method === 'POST') return { direct_debit_subscription: { id: 'd-1', status: 'scheduled' } };
	if (path === 'sepa/direct_debit_mandates') return list('direct_debit_mandates', mandates.map((id) => ({ id })));
	if (path === 'sepa/direct_debit_collections') return list('direct_debit_collections', collections);
	return list('direct_debit_subscriptions', directDebits);
};

async function run(changes, qonto, options) {
	const { requests, output } = await runNode(
		[changes].flat().map((item) => ({ ...parameters, ...item })),
		{ version: 3.1, respond: createQonto(qonto), ...options },
	);
	return { requests, sent: requests.filter(({ method }) => method === 'POST'), output: output.map(({ json }) => json) };
}

test('a direct debit is created once, without an end only if the user wants that', async () => {
	const { sent, output } = await run({});
	assert.deepEqual(sent[0].body.direct_debit_subscription, {
		client_id: 'c-1',
		direct_debit_mandate_id: 'm-1',
		bank_account_id: 'account-1',
		initial_collection_date: '2099-01-15',
		amount: { value: '250.00', currency: 'EUR' },
		reference: 'INV-1',
		notify_client: true,
		schedule_type: 'one_off',
	});
	assert.deepEqual(output, [{ id: 'd-1', status: 'scheduled', duplicate: false }]);

	const endless = await run({ frequency: 'monthly', count: 0 });
	assert.equal('schedule_total_collection_count' in endless.sent[0].body.direct_debit_subscription, false);
});

test('a direct debit with a new mandate lets Qonto ask for the signature', async () => {
	const { sent } = await run({ mandate: 'new' });
	const { direct_debit_subscription: body } = sent[0].body;
	assert.equal('direct_debit_mandate_id' in body, false);
	assert.equal(body.send_mandate_signature_email, true);
});

for (const [name, changes, collections, expected] of [
	['the same direct debit', {}, [], 0],
	['one with another mandate of the client', { direct_debit_mandate_id: 'm-2' }, [], 0],
	['one of another client', { direct_debit_mandate_id: 'm-9' }, [], 1],
	['one with another amount', { amount: { value: '25.00', currency: 'EUR' } }, [], 1],
	['one with another reference', { reference: 'INV-2' }, [], 1],
	['a regular one', { schedule_type: 'monthly' }, [], 1],
	['a canceled one', { status: 'canceled' }, [], 1],
	['a collected one', { status: 'completed' }, ['completed'], 0],
	['one that the bank returned', { status: 'completed' }, ['returned'], 1],
	['one that was repeated successfully', { status: 'completed' }, ['rejected', 'completed'], 0],
	['a collected one from long ago', { status: 'completed', initial_collection_date: '2026-01-02' }, ['completed'], 1],
]) {
	test(`after ${name}, ${expected} direct debits are created`, async () => {
		const { sent } = await run(
			{},
			{ directDebits: [{ ...earlier, ...changes }], collections: collections.map((status) => ({ status })) },
		);
		assert.equal(sent.length, expected);
	});
}

test('an earlier direct debit is found with the reference that Qonto stored', async () => {
	const directDebits = [{ ...earlier, reference: 'Rucklage Strasse' }];
	assert.equal((await run({ reference: 'Rücklage; Straße' }, { directDebits })).sent.length, 0);
});

test('nothing is collected twice within a run', async () => {
	const { sent, output } = await run([{}, {}]);
	assert.equal(sent.length, 1);
	assert.equal(output[1].duplicate, true);
});

test('nothing is collected if the check fails', async () => {
	for (const fail of ['sepa/direct_debit_mandates', 'sepa/direct_debit_subscriptions']) {
		const { sent, output } = await run({}, { fail }, { continueOnFail: true });
		assert.ok(!sent.some(({ path }) => path !== fail));
		assert.match(output[0].error, /could not check/);
	}
});

test('a mandate can mention the first payment', async () => {
	const { requests } = await runNode(
		{
			...parameters,
			resource: 'directDebitMandate',
			sendEmail: true,
			hasPayment: true,
			frequency: 'monthly',
			count: 12,
			notifyClient: false,
		},
		{ version: 3.1, respond: () => ({ direct_debit_mandate: {} }) },
	);
	assert.deepEqual(requests[0].body.direct_debit_mandate, {
		client_id: 'c-1',
		send_mandate_signature_email: true,
		payment_info: {
			first_payment: {
				collection_date: '2099-01-15',
				amount: { value: '250.00', currency: 'EUR' },
				reference: 'INV-1',
			},
			notify_client: false,
			schedule_type: 'monthly',
			schedule_total_collection_count: 12,
		},
	});
});
