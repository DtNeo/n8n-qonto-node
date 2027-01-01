const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const create = {
	authentication: 'oAuth2',
	resource: 'card',
	operation: 'create',
	holderId: 'm-1',
	bankAccountId: 'account-1',
	monthlyLimit: 500,
};
const respond = ({ path, method }) => {
	if (path === 'organization') return { organization: { id: 'o-1' } };
	if (path === 'membership') return { membership: { id: 'me' } };
	if (method === 'GET') return { cards: [] };
	return path === 'cards_bulk' ? { cards: [{ card: { id: '1' } }, { id: '2' }] } : { card: { id: '1' } };
};
const base = {
	bank_account_id: 'account-1',
	holder_id: 'm-1',
	initiator_id: 'me',
	organization_id: 'o-1',
};
const sentCard = ({ requests }) => requests.at(-1).body.card;

test('a virtual card is ordered by the member who connected the account', async () => {
	const result = await runNode(
		{ ...create, additionalFields: { dailyLimit: 50, categories: ['transport'] }, idempotencyKey: 'k' },
		{ respond },
	);
	assert.deepEqual(
		result.requests.map(({ path }) => path),
		['organization', 'membership', 'cards'],
	);
	assert.deepEqual(sentCard(result), {
		...base,
		card_level: 'virtual',
		payment_monthly_limit: 500,
		payment_daily_limit_option: true,
		payment_daily_limit: 50,
		categories: ['transport'],
	});
	assert.equal(result.requests.at(-1).headers['X-Qonto-Idempotency-Key'], 'k');
});

test('a flash card has a total limit and an end date', async () => {
	const result = await runNode(
		{
			...create,
			cardLevel: 'flash',
			lifespanLimit: 80,
			expiresAt: '2027-02-01T12:00:00Z',
			initiatorId: 'boss',
		},
		{ respond },
	);
	assert.deepEqual(sentCard(result), {
		...base,
		initiator_id: 'boss',
		card_level: 'flash',
		payment_lifespan_limit: 80,
		pre_expires_at: '2027-02-01T12:00:00.000Z',
	});
});

test('a physical card contains its options and the address', async () => {
	const result = await runNode(
		{
			...create,
			cardLevel: 'plus',
			atm_option: true,
			atmMonthlyLimit: 300,
			shipTo: 'other',
			address: { city: 'Berlin', second_line: '' },
		},
		{ respond },
	);
	assert.deepEqual(sentCard(result), {
		...base,
		card_level: 'plus',
		payment_monthly_limit: 500,
		atm_option: true,
		nfc_option: true,
		online_option: true,
		foreign_option: true,
		atm_monthly_limit: 300,
		atm_daily_limit_option: false,
		ship_to_business: false,
		address: { city: 'Berlin' },
	});
});

test('a card without a limit is not ordered', async () => {
	const { requests, output } = await runNode({ ...create, monthlyLimit: 0 }, { continueOnFail: true });
	assert.equal(requests.length, 0);
	assert.match(output[0].json.error, /Enter a limit/);
});

test('the same card is ordered once for each member', async () => {
	const { requests, output } = await runNode(
		{ ...create, operation: 'createMany', holderIds: 'a, b, a' },
		{ respond },
	);
	assert.deepEqual(
		requests.at(-1).body.cards.map(({ card }) => card.holder_id),
		['a', 'b'],
	);
	assert.deepEqual(
		output.map(({ json }) => json.id),
		['1', '2'],
	);
});

test('a changed option keeps the other options of the card', async () => {
	const current = {
		id: '1',
		atm_option: true,
		nfc_option: false,
		online_option: true,
		foreign_option: false,
	};
	const { requests } = await runNode(
		{
			authentication: 'oAuth2',
			resource: 'card',
			operation: 'updateOptions',
			cardId: '1',
			updateFields: { atm_option: false },
		},
		{ respond: ({ method }) => (method === 'GET' ? { cards: [current] } : { card: current }) },
	);
	assert.deepEqual(requests[1].body, {
		card: { atm_option: false, nfc_option: false, online_option: true, foreign_option: false },
	});
});

test('an unknown card is an error', async () => {
	await assert.rejects(
		runNode(
			{ authentication: 'oAuth2', resource: 'card', operation: 'get', cardId: 'x' },
			{ respond: () => ({ cards: [] }) },
		),
		/no card with the ID "x"/,
	);
});
