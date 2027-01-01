const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const list = { resource: 'transactions', operation: 'listTransactions' };

/** Three pages with 100, 100 and 50 transactions. */
const pagedResponse = (pageParameter) => (request, count) => {
	assert.ok(count <= 10, 'the node does not stop requesting pages');
	const page = Number(request.qs[pageParameter] ?? 1);
	const length = page === 3 ? 50 : 100;
	return {
		transactions: Array.from({ length }, (_, i) => ({ id: (page - 1) * 100 + i })),
		meta: { current_page: page, total_pages: 3 },
	};
};

test('Return All reads every page once', async () => {
	const { requests, output } = await runNode(
		{ ...list, returnAll: true },
		{ respond: pagedResponse('page') },
	);
	assert.equal(requests.length, 3);
	assert.equal(output.length, 250);
	assert.equal(new Set(output.map(({ id }) => id)).size, 250);
});

test('a limit above one page returns different entries', async () => {
	const { requests, output } = await runNode(
		{ ...list, limit: 150 },
		{ respond: pagedResponse('page') },
	);
	assert.equal(requests.length, 2);
	assert.equal(new Set(output.map(({ id }) => id)).size, 150);
});

test('an ignored page parameter fails instead of repeating page 1', async () => {
	await assert.rejects(
		runNode({ ...list, returnAll: true }, { respond: pagedResponse('ignored') }),
		/did not return page 2/,
	);
});

test('an empty list returns no entries', async () => {
	const { output } = await runNode(
		{ ...list, returnAll: true },
		{ respond: () => ({ transactions: [], meta: { current_page: 1, total_pages: 0 } }) },
	);
	assert.deepEqual(output, []);
});

test('filters do not carry over to the next item', async () => {
	const { requests } = await runNode([
		{ ...list, filters: { side: 'credit' } },
		{ ...list, filters: {} },
	]);
	assert.equal(requests[0].qs.side, 'credit');
	assert.ok(!('side' in requests[1].qs));
});

for (const [input, expected] of [
	['2027-01-01T00:00:00.000+01:00', '2026-12-31T23:00:00.000Z'],
	['2026-12-31T23:00:00.000Z', '2026-12-31T23:00:00.000Z'],
	['2026-12-31T23:00:00', '2026-12-31T23:00:00'],
	['2026-12-31', '2026-12-31'],
]) {
	test(`the date filter ${input} is sent as ${expected}`, async () => {
		const { requests } = await runNode({ ...list, filters: { updated_at_from: input } });
		assert.equal(requests[0].qs.updated_at_from, expected);
	});
}
