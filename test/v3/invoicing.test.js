const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const updateClient = { resource: 'client', operation: 'update', clientId: '1' };
const createInvoice = {
	resource: 'clientInvoice',
	operation: 'create',
	issueDate: '2027-01-01',
	dueDate: '2027-01-15',
};
const invoice = () => ({ client_invoice: { id: '1' } });

test('a partly changed address of a client keeps its other parts', async () => {
	const { requests } = await runNode(
		{ ...updateClient, details: { billingCity: 'Hamburg', email: 'a@b.test' } },
		{
			respond: () => ({
				client: {
					id: '1',
					name: 'Acme',
					billing_address: { city: 'Berlin', zip_code: '10115', province_code: null },
				},
			}),
		},
	);
	assert.deepEqual(
		requests.map(({ method, path }) => `${method} ${path}`),
		['GET clients/1', 'PATCH clients/1'],
	);
	assert.deepEqual(requests[1].body, {
		email: 'a@b.test',
		billing_address: { city: 'Hamburg', zip_code: '10115' },
	});
});

test('a client without a changed address is updated with one request', async () => {
	const { requests } = await runNode(
		{ ...updateClient, details: { name: 'New' } },
		{ respond: () => ({ client: { id: '1' } }) },
	);
	assert.deepEqual(
		requests.map(({ method, body }) => ({ method, body })),
		[{ method: 'PATCH', body: { name: 'New' } }],
	);
});

for (const parameters of [
	updateClient,
	{ resource: 'clientInvoice', operation: 'update' },
	{ resource: 'quote', operation: 'update' },
]) {
	test(`${parameters.resource}: an update without changes is not sent`, async () => {
		const { requests, output } = await runNode(parameters, { continueOnFail: true });
		assert.equal(requests.length, 0);
		assert.match(output[0].json.error, /at least one field/);
	});
}

test('items can be given in the format of Qonto', async () => {
	const items = [{ title: 'A', quantity: '1', vat_rate: '0.19' }];
	for (const itemsJson of [JSON.stringify(items), items]) {
		const { requests } = await runNode(
			{ ...createInvoice, itemsSource: 'json', itemsJson },
			{ respond: invoice },
		);
		assert.deepEqual(requests[0].body.items, items);
	}
});

for (const [name, parameters, message] of [
	['no items', {}, /at least one item/],
	['invalid JSON', { itemsSource: 'json', itemsJson: '[{' }, /not valid JSON/],
]) {
	test(`an invoice with ${name} is not sent`, async () => {
		const { requests, output } = await runNode(
			{ ...createInvoice, ...parameters },
			{ continueOnFail: true },
		);
		assert.equal(requests.length, 0);
		assert.match(output[0].json.error, message);
	});
}

test('an item without VAT contains the exemption code', async () => {
	const item = { title: 'A', quantity: 1, unitPrice: 10, vatRate: 0, vatExemptionReason: 'S19.1' };
	const { requests } = await runNode(
		{ ...createInvoice, items: { item: [item] } },
		{ respond: invoice },
	);
	assert.deepEqual(requests[0].body.items, [
		{
			title: 'A',
			quantity: '1',
			unit_price: { value: '10', currency: 'EUR' },
			vat_rate: '0',
			vat_exemption_reason: 'S19.1',
		},
	]);
});

test('the file of an invoice is added to the output', async () => {
	const { output, downloads } = await runNode(
		{ resource: 'clientInvoice', operation: 'get', clientInvoiceId: '1', download: true },
		{
			respond: ({ path }) =>
				path === 'attachments/a-1'
					? {
							attachment: {
								url: 'https://files.test/a-1',
								file_name: 'invoice.pdf',
								file_content_type: 'application/pdf',
							},
						}
					: { client_invoice: { id: '1', attachment_id: 'a-1' } },
		},
	);
	assert.equal(downloads[0].url, 'https://files.test/a-1');
	assert.deepEqual(output[0].json, { id: '1', attachment_id: 'a-1' });
	assert.equal(output[0].binary.data.fileName, 'invoice.pdf');
});

test('a file that Qonto has not created yet is explained', async () => {
	const { output } = await runNode(
		{ resource: 'quote', operation: 'get', quoteId: '1', download: true },
		{ respond: () => ({ quote: { id: '1', attachment_id: null } }), continueOnFail: true },
	);
	assert.match(output[0].json.error, /has not created the file yet/);
});

test('files are sent in the field that Qonto expects', async () => {
	const imported = await runNode(
		{ resource: 'clientInvoice', operation: 'import', importClients: false },
		{ respond: () => ({ client_invoices: [] }) },
	);
	assert.equal(imported.requests[0].body.get('client_invoices').name, 'invoice.pdf');
	assert.equal(imported.requests[0].body.get('import_clients'), 'false');

	const uploaded = await runNode(
		{ resource: 'clientInvoice', operation: 'uploadFile' },
		{ respond: () => ({ data: { id: '1' } }) },
	);
	assert.equal(uploaded.requests[0].body.get('client_invoices_upload').name, 'invoice.pdf');
});

test('an invoice is never created twice after too many requests', async () => {
	const { requests } = await runNode(
		{ ...createInvoice, itemsSource: 'json', itemsJson: '[{}]' },
		{
			respond: () => {
				throw Object.assign(new Error('429'), { response: { status: 429, data: {} } });
			},
			continueOnFail: true,
		},
	);
	assert.equal(requests.length, 1);
});

const recurring = {
	id: '1',
	status: 'active',
	client_id: 'c-1',
	client_name: 'Acme',
	start_date: '2027-01-01',
	frequency: { value: 1, recurrence: 'monthly' },
	payment_terms_days: 30,
	invoice_status: 'draft',
	purchase_order: 'PO',
	project_reference: '',
	contract_reference: '',
	terms_and_conditions: 'Terms',
	header: '',
	footer: '',
	currency: 'EUR',
	amount_due: { value: '119', currency: 'EUR' },
	bank_account: { iban: 'DE89370400440532013000', bic: 'X' },
	email_template: { send_to: ['a@b.test'], copy_to_self: false, email_title: 'Invoice', email_body: 'Hi' },
	direct_debit_enabled: true,
	direct_debit_mandate_id: 'm-1',
	is_einvoice: false,
	items: [
		{
			title: 'Hosting',
			description: '',
			quantity: '1',
			unit_price: { value: '100', currency: 'EUR' },
			vat_rate: '0.19',
		},
	],
};
const keptFields = {
	client_id: 'c-1',
	start_date: '2027-01-01',
	frequency: { value: 1, recurrence: 'monthly' },
	payment_terms_days: 30,
	invoice_status: 'draft',
	currency: 'EUR',
	email_template: recurring.email_template,
	purchase_order: 'PO',
	terms_and_conditions: 'Terms',
	bank_account: { iban: 'DE89370400440532013000' },
	items: [
		{
			title: 'Hosting',
			quantity: '1',
			unit_price: { value: '100', currency: 'EUR' },
			vat_rate: '0.19',
		},
	],
};

test('an update of a recurring invoice keeps everything else', async () => {
	const update = async (updateFields) => {
		const { requests } = await runNode(
			{ resource: 'recurringInvoice', operation: 'update', recurringInvoiceId: '1', updateFields },
			{ respond: () => ({ recurring_invoice: recurring }) },
		);
		assert.equal(requests[1].method, 'PUT');
		return requests[1].body;
	};
	assert.deepEqual(await update({ endDate: '2027-12-31' }), { ...keptFields, end_date: '2027-12-31' });
	assert.deepEqual(await update({ paymentTerms: 0, sendTo: 'new@b.test' }), {
		...keptFields,
		payment_terms_days: 0,
		email_template: { ...recurring.email_template, send_to: ['new@b.test'] },
	});
});

test('a recurring invoice without VAT uses its own name for the exemption code', async () => {
	const item = { title: 'A', quantity: 1, unitPrice: 10, vatRate: 0, vatExemptionReason: 'S19.1' };
	const { requests } = await runNode(
		{
			resource: 'recurringInvoice',
			operation: 'create',
			startDate: '2027-02-01',
			items: { item: [item] },
		},
		{ respond: () => ({ recurring_invoice: { id: '1' } }) },
	);
	assert.equal(requests[0].body.items[0].vat_exemption_code, 'S19.1');
	assert.equal('vat_exemption_reason' in requests[0].body.items[0], false);
});
