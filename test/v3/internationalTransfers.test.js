const assert = require('node:assert/strict');
const { test } = require('node:test');
const { toUuid } = require('../../dist/nodes/Qonto/shared');
const { runNode, wrapError } = require('./helpers');

const parameters = {
	authentication: 'oAuth2',
	resource: 'internationalTransfer',
	operation: 'create',
	bankAccountId: 'account-1',
	internationalBeneficiaryId: 'b-1',
	targetAccountId: '123456',
	currency: 'USD',
	amount: '110',
	reference: 'Invoice 1',
	details: '{"transferPurpose": "goods"}',
	idempotencyKey: 'invoice-1',
};
const quote = {
	id: 'q-1',
	source_amount: { value: '100.00', currency: 'EUR' },
	target_amount: { value: '110.00', currency: 'USD' },
	rate: 1.1,
	fees: { total_amount: { value: '5.00', currency: 'EUR' } },
};
const earlier = {
	id: 't-0',
	beneficiary_id: 'b-1',
	// The exchange rate was different
	source_amount: { value: '98.00', currency: 'EUR' },
	target_amount: { value: '110.00', currency: 'USD' },
	reference: 'Invoice 1',
	status: 'settled',
	created_at: new Date().toISOString(),
};
const ACCOUNTS = { 'b-1': '111', 'b-2': '222', 'b-3': '111' };

const createQonto = ({ transfers = [], approval = false } = {}) => ({ path, method, headers }) => {
	const meta = { current_page: 1, total_pages: 1 };
	if (method === 'GET' && path === 'international/transfers') return { transfers, meta };
	if (path === 'international/beneficiaries') {
		return { beneficiaries: Object.entries(ACCOUNTS).map(([id, account]) => ({ id, account_identifier: account })), meta };
	}
	if (path === 'international/quotes') return { quote };
	if (path.startsWith('sca_sessions/')) return { result: 'allow' };
	assert.equal(path, 'international/transfers');
	if (approval && !headers['X-Qonto-Sca-Session-Token']) {
		throw wrapError(428, [{ code: 'sca_required', sca_session_token: 's-1' }]);
	}
	return { transfer: { id: 't-1', status: 'TRANSACTION_STATUS_PROCESSING' } };
};

async function run(changes, qonto, options) {
	const items = Array.isArray(changes) ? changes : [changes];
	const { requests, output } = await runNode(
		items.map((item) => ({ ...parameters, ...item })),
		{ version: 3.1, respond: createQonto(qonto), ...options },
	);
	const payments = requests.filter(({ path, method }) => method === 'POST' && path === 'international/transfers');
	return { requests, payments, output: output.map(({ json }) => json) };
}

test('an international transfer is sent with a new quote after the approval', async () => {
	const { requests, payments, output } = await run({ additionalFields: { attachmentIds: 'f-1' } }, { approval: true });
	assert.deepEqual(
		requests.map(({ path }) => path),
		[
			'international/transfers',
			'international/quotes',
			'international/transfers',
			'sca_sessions/s-1',
			'international/transfers',
		],
	);
	assert.deepEqual(payments[1].body, {
		beneficiary_id: 'b-1',
		target_account_id: '123456',
		bank_account_id: 'account-1',
		quote_id: 'q-1',
		source_amount: quote.source_amount,
		target_amount: quote.target_amount,
		details: { transferPurpose: 'goods', reference: 'Invoice 1' },
		attachment_ids: ['f-1'],
	});
	assert.equal(payments[1].headers['X-Qonto-Idempotency-Key'], toUuid('invoice-1'));
	assert.deepEqual(output, [
		{ id: 't-1', status: 'TRANSACTION_STATUS_PROCESSING', rate: 1.1, fees: quote.fees, duplicate: false },
	]);
});

test('the amount can also be what you send', async () => {
	const { requests } = await run({ fixedSide: 'source', amount: '100' });
	const { body } = requests.find(({ path }) => path === 'international/quotes');
	assert.deepEqual(body, { source_currency: 'EUR', target_currency: 'USD', source_amount: '100' });
});

test('a key becomes the same valid UUID each time, and a UUID stays as it is', () => {
	assert.match(toUuid('invoice-1'), /^[\da-f]{8}-[\da-f]{4}-8[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
	assert.equal(toUuid('invoice-1'), toUuid('invoice-1'));
	assert.notEqual(toUuid('invoice-1'), toUuid('invoice-2'));
	const uuid = '123e4567-e89b-12d3-a456-426614174000';
	assert.equal(toUuid(uuid), uuid);
});

test('an earlier transfer is found although the exchange rate has changed', async () => {
	const { requests, payments, output } = await run({}, { transfers: [earlier] });
	assert.equal(payments.length, 0);
	assert.equal(requests.length, 1);
	assert.deepEqual(output, [{ ...earlier, duplicate: true }]);
});

for (const [name, changes, expected] of [
	['another beneficiary with the same account', { beneficiary_id: 'b-3' }, 0],
	['another beneficiary with another account', { beneficiary_id: 'b-2' }, 1],
	['a beneficiary that Qonto does not list', { beneficiary_id: 'deleted' }, 0],
	['another amount', { target_amount: { value: '111.00', currency: 'USD' } }, 1],
	['another currency', { target_amount: { value: '110.00', currency: 'GBP' } }, 1],
	['another reference', { reference: 'Invoice 2' }, 1],
	['the status declined', { status: 'declined' }, 1],
]) {
	test(`with an earlier transfer to or with ${name}, ${expected} transfers are sent`, async () => {
		const { payments } = await run({}, { transfers: [{ ...earlier, ...changes }] }, { continueOnFail: true });
		assert.equal(payments.length, expected);
	});
}

test('an earlier transfer is found with the reference that Qonto stored', async () => {
	const transfers = [{ ...earlier, reference: 'Rucklage Strasse' }];
	assert.equal((await run({ reference: 'Rücklage; Straße' }, { transfers })).payments.length, 0);
});

test('the same transfer is sent once within a run', async () => {
	const { payments, output } = await run([{ idempotencyKey: '' }, { idempotencyKey: '' }]);
	assert.equal(payments.length, 1);
	assert.deepEqual(output.map(({ duplicate }) => duplicate), [false, true]);
});

test('nothing is sent if the transfer costs more than allowed', async () => {
	const count = async (maximumCost) => {
		const { payments } = await run({ additionalFields: { maximumCost } }, {}, { continueOnFail: true });
		return payments.length;
	};
	assert.equal(await count(104.99), 0);
	assert.equal(await count(105), 1);
});

for (const [name, changes, message] of [
	['a wrong currency', { currency: 'Dollar' }, /not a valid currency/],
	['a wrong amount', { amount: '1,5' }, /not a valid amount/],
	['details that are a list', { details: '[1]' }, /must be an object/],
]) {
	test(`${name} is rejected before the first request`, async () => {
		const { requests, output } = await run(changes, {}, { continueOnFail: true });
		assert.equal(requests.length, 0);
		assert.match(output[0].error, message);
	});
}
