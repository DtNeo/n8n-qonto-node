const assert = require('node:assert/strict');
const { test } = require('node:test');
const { node, nodes, runNode } = require('./helpers');

/** Open a list in the editor. `respond` receives each request and returns the answer of Qonto. */
async function open(method, respond, filter, paginationToken) {
	const requests = [];
	const context = {
		getNode: () => ({ name: 'Qonto' }),
		getNodeParameter: () => 'logKey',
		getCredentials: async () => ({ environment: 'production' }),
		helpers: {
			httpRequestWithAuthentication: async (_type, options) => {
				const request = { ...options, path: options.url.replace('https://thirdparty.qonto.com/v2/', '') };
				requests.push(request);
				return respond(request);
			},
		},
	};
	const result = await node.methods.listSearch[method].call(context, filter, paginationToken);
	return { requests, ...result };
}

const meta = (totalPages = 1) => ({ total_pages: totalPages });
const getNames = ({ results }) => results.map(({ name }) => name);

/** All fields of a node version, also those inside of collections. */
const flatten = (fields) =>
	fields.flatMap((field) => [
		field,
		...flatten((['collection', 'fixedCollection'].includes(field.type) && field.options) || []),
		...flatten(field.values ?? []),
	]);

test('every field with a list has a method for it', () => {
	const fields = flatten(node.description.properties).filter(({ type }) => type === 'resourceLocator');
	assert.ok(fields.length > 20);
	for (const { name, modes } of fields) {
		assert.ok(modes[0].typeOptions.searchListMethod in node.methods.listSearch, name);
	}
});

test('version 3 keeps its text fields for IDs', () => {
	const fields = flatten(nodes[3].description.properties);
	assert.ok(!fields.some(({ type }) => type === 'resourceLocator'));
	const { type, displayName, default: fallback } = fields.find(({ name }) => name === 'clientInvoiceId');
	assert.deepEqual([type, displayName, fallback], ['string', 'Client Invoice ID', '']);
});

test('clients are searched by Qonto', async () => {
	const respond = () => ({
		clients: [
			{ id: '1', name: 'Müller GmbH' },
			{ id: '2', first_name: 'Anna', last_name: 'Muller' },
		],
		meta: meta(),
	});
	const found = await open('searchClients', respond, 'Muller');
	assert.deepEqual(found.requests[0].qs.filter, { name: 'Muller' });
	assert.deepEqual(getNames(found), ['Müller GmbH', 'Anna Muller']);
	// Qonto refuses a search for one character
	const short = await open('searchClients', respond, 'A');
	assert.equal('filter' in short.requests[0].qs, false);
	assert.deepEqual(getNames(short), ['Anna Muller']);
});

test('suppliers are searched by Qonto', async () => {
	const found = await open('searchSuppliers', () => ({ suppliers: [{ id: '1', name: 'Acme' }], meta: meta(2) }), 'acme');
	assert.deepEqual(found.requests[0].body.filter, { search: 'acme' });
	assert.deepEqual(found.results, [{ name: 'Acme', value: '1' }]);
	assert.equal(found.paginationToken, '2');
});

test('beneficiaries are found by name and IBAN', async () => {
	const respond = () => ({
		beneficiaries: [
			{ id: '1', name: 'Acme', iban: 'DE89370400440532013000', trusted: true },
			{ id: '2', name: 'Other', iban: 'NL91ABNA0417164300' },
		],
		meta: meta(),
	});
	assert.deepEqual(getNames(await open('searchBeneficiaries', respond)), ['Acme · …3000 · trusted', 'Other · …4300']);
	assert.deepEqual(getNames(await open('searchBeneficiaries', respond, 'de89 3704')), ['Acme · …3000 · trusted']);
});

test('invoices show their number, partner, amount and status', async () => {
	const amount = { value: '119.00', currency: 'EUR' };
	const clientInvoices = await open('searchClientInvoices', () => ({
		client_invoices: [
			{ id: '1', number: 'INV-1', client: { name: 'Acme' }, total_amount: amount, status: 'unpaid' },
			{ id: '2', number: null, client: null, status: 'draft' },
		],
		meta: meta(),
	}));
	assert.equal(clientInvoices.requests[0].qs.exclude_imported, false);
	assert.deepEqual(getNames(clientInvoices), ['INV-1 · Acme · 119.00 EUR · unpaid', 'No number · draft']);

	const supplierInvoices = await open(
		'searchSupplierInvoices',
		() => ({
			supplier_invoices: [
				{ id: '1', invoice_number: 'S-1', supplier_name: 'Cloud', total_amount: amount, status: 'to_review' },
				{ id: '2', invoice_number: null, file_name: 'scan.pdf', supplier_name: null, status: 'to_review' },
			],
			meta: meta(),
		}),
		'scan',
	);
	assert.deepEqual(getNames(supplierInvoices), ['scan.pdf · to_review']);
});

test('a search continues on the next pages until it finds something', async () => {
	const respond = ({ qs }) => ({
		client_invoices: [{ id: String(qs.page), number: `INV-${qs.page}` }],
		meta: meta(20),
	});
	const found = await open('searchClientInvoices', respond, 'INV-3');
	assert.deepEqual(found.requests.map(({ qs }) => qs.page), [1, 2, 3]);
	assert.deepEqual([getNames(found), found.paginationToken], [['INV-3'], '4']);

	const later = await open('searchClientInvoices', respond, 'INV-19', '4');
	assert.deepEqual([later.results, later.paginationToken, later.requests.length], [[], '9', 5]);
});

test('a selected entry, a typed ID and plain text lead to the same request', async () => {
	for (const clientId of [
		{ __rl: true, mode: 'list', value: 'c-1', cachedResultName: 'Acme' },
		{ __rl: true, mode: 'id', value: ' c-1 ' },
		'c-1',
	]) {
		const { requests } = await runNode(
			{ resource: 'client', operation: 'get', clientId },
			{ version: 3.1, respond: () => ({ client: {} }) },
		);
		assert.equal(requests[0].path, 'clients/c-1');
	}
	await assert.rejects(
		runNode({ resource: 'client', operation: 'get', clientId: { mode: 'list', value: '' } }, { version: 3.1 }),
		/valid ID is required/,
	);
});

test('a selected beneficiary works in a list of transfers', async () => {
	const { requests } = await runNode(
		{
			authentication: 'oAuth2',
			resource: 'request',
			operation: 'createMultiTransfer',
			transfers: {
				transfer: [
					{ beneficiary_id: { __rl: true, mode: 'list', value: 'b-1' }, amount: '1', reference: 'A' },
					{ beneficiary_id: { __rl: true, mode: 'list', value: '' }, name: 'B', iban: 'DE02120300000000202051', amount: '2', reference: 'B' },
				],
			},
		},
		{
			version: 3.1,
			respond: ({ method }) =>
				method === 'GET'
					? { beneficiaries: [{ id: 'b-1', name: 'A', iban: 'DE89370400440532013000' }], meta: meta() }
					: { request_multi_transfer: {} },
		},
	);
	assert.deepEqual(
		requests.at(-1).body.request_multi_transfer.transfers.map((transfer) => transfer.credit_account_name),
		['A', 'B'],
	);
});
