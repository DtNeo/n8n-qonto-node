const assert = require('node:assert/strict');
const { test } = require('node:test');
const { QontoApi } = require('../../dist/credentials/QontoApi.credentials.js');
const { runNode } = require('./helpers');

const showTransaction = { resource: 'transactions', operation: 'showTransaction' };

test('the API key is injected by n8n and not part of the request options', async () => {
	const { requests } = await runNode(showTransaction);
	assert.equal(requests[0].credentialType, 'qontoApi');
	assert.ok(!JSON.stringify(requests[0]).includes('test-secret'));
	assert.equal(
		new QontoApi().authenticate.properties.headers.Authorization,
		'={{$credentials.login}}:{{$credentials.secretKey}}',
	);
});

test('the secret key is a password field', () => {
	const field = new QontoApi().properties.find(({ name }) => name === 'secretKey');
	assert.equal(field.typeOptions.password, true);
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
