const assert = require('node:assert/strict');
const { test } = require('node:test');
const { listOperations, runNode } = require('./helpers');

const list = (key, entry = { id: '1' }) => ({
	[key]: [entry],
	meta: { current_page: 1, total_pages: 1 },
});
const page = { page: 1, per_page: 50 };

/** For each operation: the documented request, the response of Qonto and the expected output. */
const OPERATIONS = {
	'attachment/getAll': {
		request: 'GET transactions/test-transactionId/attachments',
		query: page,
		response: list('attachments'),
	},
	'attachment/get': { request: 'GET attachments/test-attachmentId', response: { attachment: { id: '1' } } },
	'attachment/upload': { request: 'POST attachments', response: { attachment: { id: '1' } } },
	'attachment/uploadToTransaction': {
		request: 'POST transactions/test-transactionId/attachments',
		response: '',
		output: { success: true, transaction_id: 'test-transactionId' },
	},
	'attachment/remove': {
		request: 'DELETE transactions/test-transactionId/attachments/test-attachmentId',
		response: '',
		output: {
			success: true,
			transaction_id: 'test-transactionId',
			attachment_id: 'test-attachmentId',
		},
	},
	'attachment/removeAll': {
		request: 'DELETE transactions/test-transactionId/attachments',
		response: '',
		output: { success: true, transaction_id: 'test-transactionId' },
	},
	'bankAccount/getAll': { request: 'GET bank_accounts', query: page, response: list('bank_accounts') },
	'bankAccount/get': {
		request: 'GET bank_accounts/test-bankAccountId',
		response: { bank_account: { id: '1' } },
	},
	'bankAccount/downloadIbanCertificate': {
		request: 'GET bank_accounts/test-bankAccountId/iban_certificate',
		response: Buffer.from('pdf'),
		output: { bank_account_id: 'test-bankAccountId' },
	},
	'internalTransfer/create': {
		parameters: { amount: '12.50' },
		request: 'POST internal_transfers',
		body: {
			internal_transfer: {
				debit_iban: 'test-debitIban',
				credit_iban: 'test-creditIban',
				reference: 'test-reference',
				amount: '12.50',
				currency: 'EUR',
			},
		},
		response: { internal_transfer: { id: '1' } },
	},
	'label/getAll': { request: 'GET labels', query: page, response: list('labels') },
	'label/get': { request: 'GET labels/test-labelId', response: { label: { id: '1' } } },
	'membership/getAll': { request: 'GET memberships', query: page, response: list('memberships') },
	'organization/get': {
		request: 'GET organization',
		query: { include_external_accounts: false },
		response: { organization: { id: '1' } },
	},
	'request/getAll': {
		request: 'GET requests',
		query: { ...page, sort_by: 'created_at:desc' },
		response: list('requests'),
	},
	'statement/getAll': {
		request: 'GET statements',
		query: { ...page, sort_by: 'period:desc' },
		response: list('statements'),
	},
	'statement/get': { request: 'GET statements/test-statementId', response: { statement: { id: '1' } } },
	'transaction/getAll': {
		request: 'GET transactions',
		query: { ...page, bank_account_id: 'test-bankAccountId', sort_by: 'settled_at:desc' },
		response: list('transactions'),
	},
	'transaction/get': {
		request: 'GET transactions/test-transactionId',
		query: { includes: [] },
		response: { transaction: { id: '1' } },
	},
	'transaction/getLinked': {
		request: 'GET transactions/test-transactionId/child_transaction_links',
		query: { ...page, link_types: [] },
		response: list('links'),
	},
};

test('every operation in the editor is covered by this file', () => {
	const offered = listOperations().map(({ resource, operation }) => `${resource}/${operation}`);
	assert.deepEqual(offered.sort(), Object.keys(OPERATIONS).sort());
});

for (const [name, expected] of Object.entries(OPERATIONS)) {
	test(`${name} sends the documented request and returns the data`, async () => {
		const [resource, operation] = name.split('/');
		const { requests, output } = await runNode(
			{ resource, operation, ...expected.parameters },
			{ respond: () => expected.response },
		);

		assert.equal(requests.length, 1);
		const [{ method, path, qs, body }] = requests;
		assert.equal(`${method} ${path}`, expected.request);
		assert.deepEqual(qs, expected.query ?? {});
		if (expected.body) assert.deepEqual(body, expected.body);
		assert.deepEqual(
			output.map(({ json, pairedItem }) => ({ json, pairedItem })),
			[{ json: expected.output ?? { id: '1' }, pairedItem: { item: 0 } }],
		);
	});
}
