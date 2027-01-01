const assert = require('node:assert/strict');
const { test } = require('node:test');
const { node, runNode, wrapError } = require('./helpers');

const getAll = { resource: 'transaction', operation: 'getAll' };
const get = { resource: 'transaction', operation: 'get' };
const transfer = { resource: 'internalTransfer', operation: 'create', amount: '10' };
const transferred = () => ({ internal_transfer: { id: '1' } });
const empty = () => ({ transactions: [], meta: { current_page: 1, total_pages: 0 } });

test('Return All reads every page once', async () => {
	const { requests, output } = await runNode(
		{ ...getAll, returnAll: true },
		{
			respond: ({ qs }) => ({
				transactions: Array.from({ length: qs.page === 3 ? 50 : 100 }, (_, i) => ({
					id: (qs.page - 1) * 100 + i,
				})),
				meta: { current_page: qs.page, total_pages: 3 },
			}),
		},
	);
	assert.equal(requests.length, 3);
	assert.equal(new Set(output.map(({ json }) => json.id)).size, 250);
});

test('a list without page details ends with the first incomplete page', async () => {
	const { requests, output } = await runNode(
		{ resource: 'bankAccount', operation: 'getAll', returnAll: true },
		{ respond: ({ qs }) => ({ bank_accounts: Array(qs.page === 1 ? 100 : 1).fill({ id: '1' }) }) },
	);
	assert.equal(requests.length, 2);
	assert.equal(output.length, 101);
});

test('an ignored page parameter fails instead of repeating page 1', async () => {
	await assert.rejects(
		runNode(
			{ ...getAll, returnAll: true },
			{ respond: () => ({ transactions: [{}], meta: { current_page: 1, total_pages: 2 } }) },
		),
		/did not return page 2/,
	);
});

test('filters are sent with the parameter names of Qonto', async () => {
	const { requests } = await runNode(
		{
			...getAll,
			includes: ['labels', 'attachments'],
			filters: {
				side: 'debit',
				statuses: ['pending', 'completed'],
				operationTypes: ['card'],
				withAttachments: false,
				updatedAfter: '2027-01-01T00:00:00.000+01:00',
				settledBefore: '2026-07-01T12:00:00',
				emittedAfter: '',
			},
		},
		{ respond: empty },
	);
	assert.deepEqual(requests[0].qs, {
		page: 1,
		per_page: 50,
		bank_account_id: 'test-bankAccountId',
		includes: ['labels', 'attachments'],
		sort_by: 'settled_at:desc',
		side: 'debit',
		status: ['pending', 'completed'],
		operation_type: ['card'],
		with_attachments: false,
		updated_at_from: '2026-12-31T23:00:00.000Z',
		settled_at_to: '2026-07-01T10:00:00.000Z',
	});
	assert.equal(requests[0].arrayFormat, 'brackets');
});

const listStatements = async (filters) => {
	const { requests } = await runNode(
		{ resource: 'statement', operation: 'getAll', filters },
		{ respond: () => ({ statements: [], meta: { current_page: 1, total_pages: 0 } }) },
	);
	return requests[0].qs;
};

test('statement periods are sent as months of the workflow time zone', async () => {
	const query = await listStatements({
		periodAfter: '2026-12-31T23:00:00.000Z',
		periodBefore: '2027-03-31',
	});
	assert.equal(query.period_from, '01-2027');
	assert.equal(query.period_to, '03-2027');
});

test('a single limit of the statement period is completed, because Qonto ignores it otherwise', async () => {
	const after = await listStatements({ periodAfter: '2026-07-15' });
	assert.equal(after.period_from, '07-2026');
	assert.equal(after.period_to, '12-2099');

	const before = await listStatements({ periodBefore: '2026-07-15' });
	assert.equal(before.period_from, '01-1970');
	assert.equal(before.period_to, '07-2026');

	const all = await listStatements({});
	assert.ok(!('period_from' in all) && !('period_to' in all));
});

test('an error of Qonto is shown with its details', async () => {
	const respond = () => {
		throw wrapError(422, [
			{ code: 'invalid', detail: 'amount is invalid', source: { pointer: '/internal_transfer/amount' } },
		]);
	};
	await assert.rejects(runNode(transfer, { respond }), (error) => {
		assert.equal(error.message, 'Qonto: amount is invalid (/internal_transfer/amount)');
		assert.match(error.description, /invalid.*trace-1/);
		assert.equal(error.httpCode, '422');
		return true;
	});
});

test('a missing OAuth2 scope is explained', async () => {
	const respond = () => {
		throw wrapError(403, [{ code: 'forbidden', detail: 'missing required oauth scope' }]);
	};
	await assert.rejects(runNode({ ...get, authentication: 'oAuth2' }, { respond }), (error) => {
		assert.match(error.message, /missing required oauth scope/);
		assert.match(error.description, /Developer Portal.*connect the account again/);
		return true;
	});
});

test('the staging token is sent with OAuth2 requests to the sandbox', async () => {
	const { requests } = await runNode(
		{ ...get, authentication: 'oAuth2' },
		{
			credentials: { environment: 'sandbox', XQontoStagingToken: 'token' },
			respond: () => ({ transaction: { id: '1' } }),
		},
	);
	assert.match(requests[0].url, /^https:\/\/thirdparty-sandbox\.staging\.qonto\.co\/v2\//);
	assert.deepEqual(requests[0].headers, { 'X-Qonto-Staging-Token': 'token' });
});

test('a request is repeated if Qonto reports too many requests', async () => {
	const { requests, output } = await runNode(get, {
		respond: (_, count) => {
			if (count === 1) throw wrapError(429, [{ code: 'too_many_requests' }]);
			return { transaction: { id: '1' } };
		},
	});
	assert.equal(requests.length, 2);
	assert.equal(output[0].json.id, '1');
});

test('a change without an idempotency key is never repeated', async () => {
	let count = 0;
	const respond = () => {
		count++;
		throw wrapError(429, [{ code: 'too_many_requests', detail: 'Too many requests' }]);
	};
	await assert.rejects(
		runNode({ resource: 'attachment', operation: 'removeAll' }, { respond }),
		/Too many requests/,
	);
	assert.equal(count, 1);
});

test('a transfer sends the idempotency key entered by the user', async () => {
	const { requests } = await runNode(
		[
			{ ...transfer, idempotencyKey: 'invoice-1' },
			{ ...transfer, idempotencyKey: '' },
		],
		{ respond: transferred },
	);
	assert.equal(requests[0].headers['X-Qonto-Idempotency-Key'], 'invoice-1');
	assert.match(requests[1].headers['X-Qonto-Idempotency-Key'], /^[0-9a-f]{64}$/);
});

test('only a retry of n8n repeats a generated idempotency key', async () => {
	const getKeys = async (options) => {
		const { requests } = await runNode([transfer, transfer], {
			respond: () => ({ internal_transfer: { id: '1' } }),
			...options,
		});
		return requests.map(({ headers }) => headers['X-Qonto-Idempotency-Key']);
	};
	const first = await getKeys();
	assert.deepEqual(await getKeys(), first);

	const others = [
		...(await getKeys({ runIndex: 1 })),
		...(await getKeys({ executionId: '2' })),
		...(await getKeys({ executionId: '' })),
		...(await getKeys({ executionId: '' })),
	];
	assert.equal(new Set([...first, ...others]).size, 10);
});

test('the error of a file request is shown with its details', async () => {
	const error = wrapError(400, []);
	error.response.data = Buffer.from('{"errors":[{"code":"x","detail":"Transfer not completed"}]}');
	await assert.rejects(
		runNode(
			{ authentication: 'oAuth2', resource: 'transfer', operation: 'downloadProof' },
			{
				respond: () => {
					throw error;
				},
			},
		),
		/Transfer not completed/,
	);
});

test('items that share an idempotency key make no transfer', async () => {
	const { requests, output } = await runNode(
		['same', 'other', 'same'].map((idempotencyKey) => ({ ...transfer, idempotencyKey })),
		{ respond: transferred, continueOnFail: true },
	);
	assert.deepEqual(
		requests.map(({ headers }) => headers['X-Qonto-Idempotency-Key']),
		['other'],
	);
	assert.match(output[2].json.error, /used by more than one item/);
	assert.deepEqual(output[2].pairedItem, { item: 2 });
});

for (const amount of ['', '0', '-5', '1,50', '1.505', 'abc']) {
	test(`the amount "${amount}" is rejected before a transfer is made`, async () => {
		const { requests, output } = await runNode(
			{ ...transfer, amount },
			{ respond: transferred, continueOnFail: true },
		);
		assert.equal(requests.length, 0);
		assert.match(output[0].json.error, /not a valid amount/);
	});
}

test('a file is downloaded without the Qonto credentials', async () => {
	const { downloads, output } = await runNode(
		{ resource: 'attachment', operation: 'get', download: true },
		{
			respond: () => ({
				attachment: { id: '1', url: 'https://files.test/1', file_name: 'a.pdf', file_content_type: 'application/pdf' },
			}),
		},
	);
	assert.deepEqual(downloads, [{ method: 'GET', url: 'https://files.test/1', encoding: 'arraybuffer' }]);
	assert.deepEqual(output[0].binary.data, {
		data: 'file content',
		fileName: 'a.pdf',
		mimeType: 'application/pdf',
	});
});

test('a file is uploaded as a form with its name and type', async () => {
	const { requests } = await runNode({ resource: 'attachment', operation: 'uploadToTransaction' });
	const file = requests[0].body.get('file');
	assert.equal(file.name, 'invoice.pdf');
	assert.equal(file.type, 'application/pdf');
	assert.equal(await file.text(), 'upload content');
});

test('IDs cannot redirect a request to another endpoint', async () => {
	const { requests } = await runNode(
		{ ...get, transactionId: '../beneficiaries' },
		{ respond: () => ({ transaction: {} }) },
	);
	assert.equal(requests[0].path, 'transactions/..%2Fbeneficiaries');
});

test('the bank account list only shows the last digits of an IBAN', async () => {
	const options = await node.methods.loadOptions.getBankAccounts.call({
		getNodeParameter: () => 'logKey',
		getCredentials: async () => ({}),
		helpers: {
			httpRequestWithAuthentication: async () => ({
				organization: {
					bank_accounts: [
						{ id: '1', name: 'Main', iban: 'DE00123456789', status: 'active' },
						{ id: '2', name: 'Old', status: 'closed' },
					],
				},
			}),
		},
	});
	assert.deepEqual(options, [
		{ name: 'Main', value: '1', description: 'IBAN ending in 6789' },
		{ name: 'Old (Closed)', value: '2', description: undefined },
	]);
});

test('an operation that needs OAuth2 sends nothing with an API key', async () => {
	await assert.rejects(
		runNode(
			{ resource: 'team', operation: 'create' },
			{ respond: () => assert.fail('No request must be sent') },
		),
		/does not accept an API key for "Create"/,
	);
});
