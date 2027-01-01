const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { createListener } = require('../dev/mock-qonto');
const { QontoApi } = require('../dist/credentials/QontoApi.credentials.js');
const { QontoOAuth2Api } = require('../dist/credentials/QontoOAuth2Api.credentials.js');
const { runNode } = require('./v3/helpers');

let server;
let address;

before(async () => {
	server = http.createServer(createListener()).listen(0, '127.0.0.1');
	await new Promise((resolve) => server.once('listening', resolve));
	address = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** Write { a: ['x'], filter: { b: 1 } } as a[]=x&filter[b]=1, like n8n does. */
function toSearch(query, prefix) {
	return Object.entries(query).flatMap(([name, value]) => {
		const key = prefix ? `${prefix}[${name}]` : name;
		if (Array.isArray(value)) return value.map((entry) => [`${key}[]`, entry]);
		return value && typeof value === 'object' ? toSearch(value, key) : [[key, value]];
	});
}

/** Send a request of the node to the mock. */
async function respond({ method, path, qs, body, headers, encoding }) {
	const isForm = body instanceof FormData;
	const response = await fetch(`${address}/v2/${path}?${new URLSearchParams(toSearch(qs))}`, {
		method,
		headers: { ...headers, authorization: 'mock', ...(!isForm && { 'content-type': 'application/json' }) },
		body: isForm ? body : body && JSON.stringify(body),
	});
	if (encoding) return Buffer.from(await response.arrayBuffer());
	const text = await response.text();
	const data = text && JSON.parse(text);
	if (!response.ok) throw Object.assign(new Error(text), { response: { status: response.status, data } });
	return data;
}

async function run(resource, operation, parameters) {
	const { output } = await runNode({ authentication: 'oAuth2', resource, operation, ...parameters }, { respond });
	return output.map(({ json }) => json);
}

const getFirstId = async (resource) => (await run(resource, 'getAll', { returnAll: true }))[0].id;

/** Lists with an operation to read one entry, and the field for its ID. */
const READABLE = {
	bankAccount: 'bankAccountId',
	beneficiary: 'beneficiaryId',
	client: 'clientId',
	clientInvoice: 'clientInvoiceId',
	creditNote: 'creditNoteId',
	label: 'labelId',
	product: 'productId',
	quote: 'quoteId',
	statement: 'statementId',
	supplier: 'supplierId',
	supplierInvoice: 'supplierInvoiceId',
	transfer: 'transferId',
};

for (const [resource, idField] of Object.entries(READABLE)) {
	test(`the mock returns a list and a single entry for ${resource}`, async () => {
		const id = await getFirstId(resource);
		const [entry] = await run(resource, 'get', { [idField]: id });
		assert.equal(entry.id, id);
	});
}

test('the mock returns the other lists', async () => {
	for (const resource of ['cashFlowCategory', 'cashFlowScenario', 'membership', 'request', 'team']) {
		assert.ok(await getFirstId(resource), resource);
	}
	assert.equal((await run('organization', 'get'))[0].bank_accounts.length, 2);
});

test('the mock filters, sorts and divides transactions into pages', async () => {
	const bankAccountId = await getFirstId('bankAccount');
	const list = (parameters) => run('transaction', 'getAll', { bankAccountId, returnAll: true, ...parameters });

	const all = await list();
	assert.equal(all.length, 108);
	assert.equal(new Set(all.map(({ id }) => id)).size, 108);
	const pending = await list({ filters: { statuses: ['pending'] } });
	assert.deepEqual(pending.map(({ status }) => status), ['pending']);
	const recent = await list({ filters: { createdAfter: new Date(Date.now() - 5 * 86400000).toISOString() } });
	assert.equal(recent.length, 5);
});

test('the mock filters statements by month, like Qonto', async () => {
	const list = (filters) => run('statement', 'getAll', { returnAll: true, filters });
	const [newest] = await list({});
	const [month, year] = newest.period.split('-');
	const limit = `${year}-${month}-15`;

	const since = await list({ periodAfter: limit });
	assert.deepEqual([...new Set(since.map(({ period }) => period))], [newest.period]);
	assert.equal((await list({ periodBefore: limit })).length, (await list({})).length);

	await assert.rejects(
		respond({ method: 'GET', path: 'statements', qs: { period_from: limit } }),
		/period_from is in invalid format/,
	);
});

test('the mock keeps changes', async () => {
	const bankAccountId = await getFirstId('bankAccount');
	const [{ id: transactionId }] = await run('transaction', 'getAll', { bankAccountId, returnAll: true });
	await run('attachment', 'uploadToTransaction', { transactionId });
	const [attachment] = await run('attachment', 'getAll', { transactionId, returnAll: true });
	assert.equal(attachment.file_name, 'invoice.pdf');
	await run('attachment', 'remove', { transactionId, attachmentId: attachment.id });
	assert.deepEqual(await run('attachment', 'getAll', { transactionId, returnAll: true }), []);

	const clientInvoiceId = await getFirstId('clientInvoice');
	await run('clientInvoice', 'markAsPaid', { clientInvoiceId });
	assert.equal((await run('clientInvoice', 'get', { clientInvoiceId }))[0].status, 'paid');
});

test('the mock makes a transfer only once for the same idempotency key', async () => {
	const transfer = {
		bankAccountId: await getFirstId('bankAccount'),
		beneficiaryId: await getFirstId('beneficiary'),
		amount: '12.50',
		reference: 'Test',
		idempotencyKey: 'key-1',
	};
	const [first] = await run('transfer', 'create', transfer);
	const [second] = await run('transfer', 'create', transfer);
	assert.equal(first.amount_cents, 1250);
	assert.equal(second.id, first.id);
});

test('the mock shows each kind of transfer to the check for earlier ones', async () => {
	const [{ bank_accounts: accounts }] = await run('organization', 'get');
	const payee = { payee: 'details', payeeName: 'New', payeeIban: 'DE02120300000000202051' };
	const bankAccountId = accounts[0].id;
	const transfers = {
		transfer: { bankAccountId, ...payee, amount: '1', reference: 'Rücklage; Straße * A' },
		recurringTransfer: { bankAccountId, ...payee, amount: '2', reference: 'Rücklage; Straße * B', firstDate: '2099-01-01', ends: 'never' },
		directDebit: {
			clientId: '00000008-0000-4000-8000-000000000001',
			mandateId: '00000022-0000-4000-8000-000000000001',
			bankAccountId,
			amount: '5',
			firstDate: '2099-01-01',
			reference: 'Rücklage; Straße * L',
		},
		internationalTransfer: {
			bankAccountId,
			internationalBeneficiaryId: '00000021-0000-4000-8000-000000000001',
			targetAccountId: '123456',
			currency: 'USD',
			amount: '4',
			reference: 'Rücklage; Straße * I',
		},
		internalTransfer: { debitIban: accounts[0].iban, creditIban: accounts[1].iban, amount: '3', reference: 'Rücklage; Straße * C' },
	};
	const create = async (resource, parameters) =>
		(await runNode({ authentication: 'oAuth2', resource, operation: 'create', ...parameters }, { respond, version: 3.1, executionId: '' }))
			.output[0].json;
	for (const [resource, parameters] of Object.entries(transfers)) {
		assert.equal((await create(resource, parameters)).duplicate, false, resource);
		assert.equal((await create(resource, parameters)).duplicate, true, resource);
	}

	const entry = (reference) => ({ name: 'New', iban: 'DE02120300000000202051', amount: '1', reference });
	const list = (...references) => ({ bankAccountId, transfersSource: 'json', transfersJson: references.map(entry) });
	const [stored] = await run('transfer', 'getAll', { returnAll: true });
	assert.equal(stored.reference, 'Rucklage Strasse  A');
	const bulk = await create('bulkTransfer', list('Rücklage; Straße * A', 'D'));
	assert.deepEqual([bulk.total_count, bulk.duplicates.length], [1, 1]);
	assert.equal((await create('bulkTransfer', list('Rücklage; Straße * A', 'D'))).duplicate, true);
});

test('the mock cancels a direct debit', async () => {
	const mandate = { clientId: '00000008-0000-4000-8000-000000000001', sendMandate: false, mandate: 'new' };
	const [{ id }] = await run('directDebit', 'create', {
		...mandate,
		duplicateCheck: 'off',
		amount: '6',
		firstDate: '2099-01-01',
	});
	assert.equal((await run('directDebit', 'cancel', { directDebitId: id }))[0].status, 'canceled');
});

test('the mock approves a request once', async () => {
	const request = { requestType: 'transfers', requestId: await getFirstId('request') };
	assert.equal((await run('request', 'approve', request))[0].status, 'approved');
	await assert.rejects(run('request', 'decline', request), /is approved/);
});

test('the mock says what it does not support', async () => {
	await assert.rejects(run('card', 'getAll', { returnAll: true }), /The mock does not support GET cards/);
});

test('the credentials for the mock fit the current credential types and only use the sandbox', () => {
	const credentials = JSON.parse(readFileSync(`${__dirname}/../dev/credentials.json`, 'utf8'));
	const types = { qontoApi: new QontoApi(), qontoOAuth2Api: new QontoOAuth2Api() };
	// Fields that n8n itself adds to OAuth2 credentials
	const inherited = ['clientId', 'clientSecret', 'oauthTokenData'];
	assert.deepEqual(credentials.map(({ type }) => type), Object.keys(types));
	for (const { type, data } of credentials) {
		assert.equal(data.environment, 'sandbox');
		const known = [...types[type].properties.map(({ name }) => name), ...inherited];
		assert.deepEqual(Object.keys(data).filter((name) => !known.includes(name)), []);
	}
});
