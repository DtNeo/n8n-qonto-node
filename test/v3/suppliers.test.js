const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode, wrapError } = require('./helpers');

const upload = { resource: 'supplierInvoice', operation: 'upload' };
const update = { resource: 'supplier', operation: 'update', supplierId: '1' };
const supplier = {
	id: '1',
	status: 'unarchived',
	name: 'Old',
	currency: 'EUR',
	address: { city: 'Berlin', zip_code: '10115' },
	payment_details: { iban: 'DE89370400440532013000' },
};
const respondWith = (current) => ({ method, body }) =>
	method === 'GET' ? current : { supplier: { id: '1', ...body.supplier } };

test('an update keeps the details that were not changed', async () => {
	const { requests } = await runNode(
		{ ...update, details: { city: 'Hamburg', email: 'a@b.test' } },
		{ respond: respondWith(supplier) },
	);
	assert.equal(requests[1].method, 'PUT');
	assert.deepEqual(requests[1].body, {
		supplier: {
			name: 'Old',
			currency: 'EUR',
			address: { city: 'Hamburg', zip_code: '10115' },
			contact_info: { email: 'a@b.test' },
			payment_details: { iban: 'DE89370400440532013000' },
		},
	});
});

for (const iban of ['DE89************3000', 'DE89XXXXXXXXXXXXXX3000']) {
	test(`an update never sends back the masked IBAN ${iban}`, async () => {
		const current = { ...supplier, payment_details: { iban } };
		const blocked = await runNode(
			{ ...update, details: { city: 'Hamburg' } },
			{ respond: respondWith(current), continueOnFail: true },
		);
		assert.equal(blocked.requests.length, 1);
		assert.match(blocked.output[0].json.error, /hides the IBAN/);

		const allowed = await runNode(
			{ ...update, details: { iban: 'DE89370400440532013000' } },
			{ respond: respondWith(current) },
		);
		assert.equal(allowed.requests[1].body.supplier.payment_details.iban, 'DE89370400440532013000');
	});
}

test('a supplier search is repeated if Qonto reports too many requests', async () => {
	const { requests } = await runNode(
		{ resource: 'supplier', operation: 'getAll' },
		{
			respond: (_, count) => {
				if (count === 1) throw wrapError(429, [{ code: 'too_many_requests' }]);
				return { suppliers: [], meta: { current_page: 1, total_pages: 0 } };
			},
		},
	);
	assert.equal(requests.length, 2);
});

test('an invoice file is uploaded with its key', async () => {
	const { requests } = await runNode(
		{ ...upload, idempotencyKey: 'mail-1', matchTransactions: false },
		{ respond: () => ({ supplier_invoices: [{ id: '1' }], errors: [] }) },
	);
	const form = requests[0].body;
	assert.equal(form.get('supplier_invoices[][file]').name, 'invoice.pdf');
	assert.equal(form.get('supplier_invoices[][idempotency_key]'), 'mail-1');
	assert.equal(form.get('skip_attachment_matcher'), 'true');
});

test('an existing attachment can become an invoice', async () => {
	const { requests } = await runNode(
		{ ...upload, source: 'attachment', attachmentId: 'a-1' },
		{ respond: () => ({ supplier_invoices: [{ id: '1' }], errors: [] }) },
	);
	assert.equal(requests[0].body.get('supplier_invoices[][attachment_id]'), 'a-1');
	assert.equal(requests[0].body.has('supplier_invoices[][file]'), false);
});

test('a rejected invoice is an error, although Qonto reports success', async () => {
	await assert.rejects(
		runNode(upload, {
			respond: () => ({
				supplier_invoices: [],
				errors: [{ code: 'invalid', detail: 'File is too large or wrong content type' }],
			}),
		}),
		/Qonto: File is too large/,
	);
});

test('the file of an invoice is downloaded through its attachment', async () => {
	const { requests, downloads, output } = await runNode(
		{ resource: 'supplierInvoice', operation: 'get', download: true },
		{
			respond: ({ path }) =>
				path.startsWith('attachments/')
					? { attachment: { url: 'https://files.test/1', file_name: 'a.pdf', file_content_type: 'application/pdf' } }
					: { supplier_invoice: { id: '1', attachment_id: 'a-1' } },
		},
	);
	assert.equal(requests[1].path, 'attachments/a-1');
	assert.equal(downloads[0].url, 'https://files.test/1');
	assert.equal(output[0].json.id, '1');
	assert.equal(output[0].binary.data.fileName, 'a.pdf');
});
