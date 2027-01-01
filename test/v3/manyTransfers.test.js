const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode, wrapError } = require('./helpers');

const ACME = { name: 'Acme', iban: 'DE89370400440532013000' };
const KNOWN = { id: 'b-1', name: 'Known', iban: 'DE02120300000000202051' };

/** Qonto with one result of the name check per payee. `null` stands for a bank that did not answer. */
const createQonto = ({ results = [], approval = false } = {}) => ({ path, body, headers }) => {
	if (path === 'sepa/beneficiaries') {
		return { beneficiaries: [KNOWN], meta: { current_page: 1, total_pages: 1 } };
	}
	if (path === 'sepa/beneficiaries/b-1') return { beneficiary: KNOWN };
	if (path === 'sepa/verify_payee') {
		return { match_result: `MATCH_RESULT_${results[0] ?? 'MATCH'}`, proof_token: { token: 'proof' } };
	}
	if (path === 'sepa/bulk_verify_payee') {
		return {
			proof_token: { token: 'proof' },
			requests: body.requests.map(({ id }, index) =>
				results[index] === null
					? { id, error_code: 'RESPONDING_BANK_NOT_AVAILABLE' }
					: { id, response: { match_result: `MATCH_RESULT_${results[index] ?? 'MATCH'}` } },
			),
		};
	}
	if (path.startsWith('sca_sessions/')) return { result: 'allow' };
	if (approval && !headers['X-Qonto-Sca-Session-Token']) {
		throw wrapError(428, [{ code: 'sca_required', sca_session_token: 's-1' }]);
	}
	return {
		recurring_transfer: { id: 'r-1' },
		bulk_transfer: { id: 'j-1' },
		request_multi_transfer: { id: 'q-1' },
	};
};
const PAYMENTS = ['sepa/recurring_transfers', 'sepa/bulk_transfers', 'requests/multi_transfers'];
const getPayments = (requests) => requests.filter(({ path }) => PAYMENTS.includes(path));

const recurring = {
	authentication: 'oAuth2',
	resource: 'recurringTransfer',
	operation: 'create',
	bankAccountId: 'account-1',
	payee: 'details',
	payeeName: ACME.name,
	payeeIban: ACME.iban,
	amount: '800',
	reference: 'Rent',
	firstDate: '2027-02-01',
	lastDate: '2027-12-01',
	idempotencyKey: 'rent',
};

test('a recurring transfer is created after the name check and the approval', async () => {
	const { requests, output } = await runNode(recurring, { respond: createQonto({ approval: true }) });
	const payments = getPayments(requests);
	assert.equal(payments.length, 2);
	assert.deepEqual(payments[1].body, {
		vop_proof_token: 'proof',
		recurring_transfer: {
			beneficiary: ACME,
			bank_account_id: 'account-1',
			amount: '800',
			reference: 'Rent',
			frequency: 'monthly',
			first_execution_date: '2027-02-01',
			last_execution_date: '2027-12-01',
		},
	});
	assert.equal(payments[1].headers['X-Qonto-Idempotency-Key'], 'rent');
	assert.deepEqual(output[0].json, { id: 'r-1', payee_check: 'MATCH' });
});

test('a recurring transfer without an end contains no last date', async () => {
	const { requests } = await runNode({ ...recurring, ends: 'never' }, { respond: createQonto() });
	assert.equal('last_execution_date' in requests.at(-1).body.recurring_transfer, false);
});

for (const [name, changes, message, results] of [
	['a wrong name', {}, /does not belong/, ['NO_MATCH']],
	['a wrong order of dates', { lastDate: '2027-01-01' }, /must be after/],
	['a wrong IBAN', { payeeIban: 'DE88370400440532013000' }, /not a valid IBAN/],
	['a wrong amount', { amount: '1,5' }, /not a valid amount/],
]) {
	test(`no recurring transfer is created with ${name}`, async () => {
		const { requests, output } = await runNode(
			{ ...recurring, ...changes },
			{ respond: createQonto({ results }), continueOnFail: true },
		);
		assert.equal(getPayments(requests).length, 0);
		assert.match(output[0].json.error, message);
	});
}

const list = [
	{ ...ACME, amount: 12.5, reference: 'A', attachment_ids: ['f-1'] },
	{ beneficiary_id: 'b-1', amount: '20', reference: 'B', scheduled_date: '2027-02-01' },
];
const bulk = {
	authentication: 'oAuth2',
	resource: 'bulkTransfer',
	operation: 'create',
	bankAccountId: 'account-1',
	transfersSource: 'json',
	transfersJson: list,
	idempotencyKey: 'salaries',
};

test('a bulk transfer is sent after all names were checked', async () => {
	const { requests, output } = await runNode(
		{ ...bulk, isAggregated: true, aggregateReference: 'Salaries' },
		{ respond: createQonto() },
	);
	const check = requests.find(({ path }) => path === 'sepa/bulk_verify_payee');
	assert.deepEqual(check.body.requests, [
		{ id: '1', beneficiary_name: 'Acme', iban: ACME.iban },
		{ id: '2', beneficiary_name: 'Known', iban: KNOWN.iban },
	]);

	const { body, headers } = requests.at(-1);
	const ids = body.bulk_transfers.map(({ client_transfer_id: id }) => id);
	assert.equal(new Set(ids).size, 2);
	assert.deepEqual(
		{ ...body, bulk_transfers: body.bulk_transfers.map(({ client_transfer_id, ...entry }) => entry) },
		{
			vop_proof_token: 'proof',
			bank_account_id: 'account-1',
			is_aggregated: true,
			reference: 'Salaries',
			bulk_transfers: [
				{ beneficiary: ACME, amount: '12.5', reference: 'A', attachment_ids: ['f-1'] },
				{ beneficiary_id: 'b-1', amount: '20', reference: 'B', scheduled_date: '2027-02-01' },
			],
		},
	);
	assert.equal(headers['X-Qonto-Idempotency-Key'], 'salaries');
	assert.equal(output[0].json.id, 'j-1');
});

test('one wrong name stops the whole bulk transfer', async () => {
	for (const result of ['NO_MATCH', 'CLOSE_MATCH', null]) {
		const { requests, output } = await runNode(bulk, {
			respond: createQonto({ results: ['MATCH', result] }),
			continueOnFail: true,
		});
		assert.equal(getPayments(requests).length, 0);
		assert.match(output[0].json.error, /^Transfer 2: .*"Known"/);
	}
});

test('a bank that did not answer is never accepted', async () => {
	const { requests } = await runNode(
		{ ...bulk, acceptedResults: ['NOT_POSSIBLE', 'NO_MATCH', 'CLOSE_MATCH'] },
		{ respond: createQonto({ results: [null] }), continueOnFail: true },
	);
	assert.equal(getPayments(requests).length, 0);
});

for (const [name, transfersJson, message] of [
	['an empty list', [], /between 1 and 400/],
	['too many entries', Array(401).fill(list[0]), /between 1 and 400/],
	['no amount', [list[0], { ...ACME, reference: 'B' }], /Transfer 2: "" is not a valid amount/],
	['no reference', [{ ...ACME, amount: '1' }], /The reference is missing/],
	['a wrong IBAN', [{ ...list[0], iban: 'DE00' }], /Transfer 1: "DE00" is not a valid IBAN/],
	['no name', [{ ...list[0], name: '' }], /name of the payee is missing/],
	['two payees in one entry', [{ ...list[1], name: 'Acme' }], /either a beneficiary ID/],
	['an unknown beneficiary', [{ ...list[1], beneficiary_id: 'x' }], /no beneficiary with the ID "x"/],
	['invalid JSON', '[{', /not valid JSON/],
]) {
	test(`no bulk transfer is sent with ${name}`, async () => {
		const { requests, output } = await runNode(
			{ ...bulk, transfersJson },
			{ respond: createQonto(), continueOnFail: true },
		);
		assert.equal(getPayments(requests).length, 0);
		assert.match(output[0].json.error, message);
	});
}

test('transfers can be entered in the editor', async () => {
	const transfer = { ...ACME, beneficiary_id: '', amount: '5', reference: 'A' };
	const { requests } = await runNode(
		{ ...bulk, transfersSource: 'fields', transfers: { transfer: [transfer] } },
		{ respond: createQonto() },
	);
	assert.deepEqual(requests.at(-1).body.bulk_transfers[0].beneficiary, ACME);
});

const multi = { ...bulk, resource: 'request', operation: 'createMultiTransfer', note: 'Salaries' };

test('many transfers can be requested for approval', async () => {
	const { requests } = await runNode(
		{ ...multi, transfersJson: [list[0]], additionalFields: { scheduledDate: '2027-02-01' } },
		{ respond: createQonto() },
	);
	assert.deepEqual(requests[0].body, {
		request_multi_transfer: {
			note: 'Salaries',
			transfers: [
				{
					credit_account_name: 'Acme',
					credit_iban: ACME.iban,
					credit_account_currency: 'EUR',
					amount: '12.5',
					currency: 'EUR',
					reference: 'A',
					attachment_ids: ['f-1'],
				},
			],
			scheduled_date: '2027-02-01',
		},
	});
});

test('a date for a single transfer is not ignored in a request', async () => {
	const { requests, output } = await runNode(multi, { respond: createQonto(), continueOnFail: true });
	assert.equal(getPayments(requests).length, 0);
	assert.match(output[0].json.error, /same date/);
});
