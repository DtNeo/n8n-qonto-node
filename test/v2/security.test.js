const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const showTransaction = { resource: 'transactions', operation: 'showTransaction' };

test('the API key is injected by n8n and not part of the request options', async () => {
	const { requests } = await runNode(showTransaction);
	assert.equal(requests[0].credentialType, 'qontoApi');
	assert.ok(!JSON.stringify(requests[0]).includes('test-secret'));
});

test('IDs cannot redirect a request to another endpoint', async () => {
	const { requests } = await runNode({ ...showTransaction, id: '../beneficiaries?x=1' });
	assert.equal(
		requests[0].url,
		'https://thirdparty.qonto.com/v2/transactions/..%2Fbeneficiaries%3Fx%3D1',
	);
});

for (const id of ['', ' ', '.', '..']) {
	test(`the ID ${JSON.stringify(id)} is rejected before a request is sent`, async () => {
		const { requests, output } = await runNode(
			{ ...showTransaction, id },
			{ continueOnFail: true },
		);
		assert.equal(requests.length, 0);
		assert.match(output[0].error, /valid ID/);
	});
}
