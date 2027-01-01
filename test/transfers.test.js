const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const KEY_HEADER = 'X-Qonto-Idempotency-Key';
const keysOf = (requests) => requests.map(({ headers }) => headers[KEY_HEADER]);

const transfers = [
	{ resource: 'internalTransactions', operation: 'createInternalTransfer' },
	{ resource: 'externalTransfers', operation: 'createAnExternalTransfer' },
	{ resource: 'externalTransfers', operation: 'createExternalTransfersWithCreditorData' },
];

for (const transfer of transfers) {
	test(`${transfer.operation} sends the key entered by the user`, async () => {
		const items = ['transaction-1', 'transaction-2'].map((idempotency_key) => ({
			...transfer,
			idempotency_key,
		}));
		const { requests } = await runNode(items);
		assert.deepEqual(keysOf(requests), ['transaction-1', 'transaction-2']);
	});

	test(`${transfer.operation} uses a random key if the field is empty`, async () => {
		const item = { ...transfer, idempotency_key: '' };
		const [first, second] = keysOf((await runNode([item, item])).requests);
		assert.match(first, /^[0-9a-f-]{36}$/);
		assert.notEqual(first, second);
	});

	test(`${transfer.operation} makes no transfer for items that share a key`, async () => {
		const items = ['same', 'unique', 'same'].map((idempotency_key) => ({
			...transfer,
			idempotency_key,
		}));
		const { requests, output } = await runNode(items, { continueOnFail: true });
		assert.deepEqual(keysOf(requests), ['unique']);
		assert.match(output[0].error, /used by more than one item/);
		assert.match(output[2].error, /used by more than one item/);
	});
}
