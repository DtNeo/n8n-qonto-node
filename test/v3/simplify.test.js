const assert = require('node:assert/strict');
const { test } = require('node:test');
const { nodes, runNode } = require('./helpers');

const invoice = {
	id: 'i-1',
	number: 'INV-1',
	status: 'unpaid',
	header: 'Long text',
	items: [{ title: 'Consulting' }],
	client: { id: 'c-1', name: 'Acme', email: 'a@b.test', billing_address: { city: 'Berlin' } },
	total_amount: { value: '119.00', currency: 'EUR' },
	paid_at: null,
};
const short = {
	id: 'i-1',
	number: 'INV-1',
	status: 'unpaid',
	client: { id: 'c-1', name: 'Acme', email: 'a@b.test' },
	total_amount: { value: '119.00', currency: 'EUR' },
	paid_at: null,
};
const get = { resource: 'clientInvoice', operation: 'get', clientInvoiceId: 'i-1' };

async function run(parameters, response) {
	const { output } = await runNode(parameters, { version: 3.1, respond: () => response });
	return output.map(({ json }) => json);
}

test('the output is complete unless the user simplifies it', async () => {
	assert.deepEqual(await run(get, { client_invoice: invoice }), [invoice]);
	assert.deepEqual(await run({ ...get, simplify: true }, { client_invoice: invoice }), [short]);
});

test('each entry of a list is simplified', async () => {
	const response = { client_invoices: [invoice, { ...invoice, client: null }], meta: { total_pages: 1 } };
	const output = await run({ resource: 'clientInvoice', operation: 'getAll', simplify: true }, response);
	assert.deepEqual(output, [short, { ...short, client: null }]);
});

test('the labels of a transaction stay in the output if they were requested', async () => {
	const transaction = { id: 't-1', amount: 5, logo: {} };
	const parameters = { resource: 'transaction', operation: 'get', transactionId: 't-1', simplify: true };
	assert.deepEqual(await run(parameters, { transaction }), [{ id: 't-1', amount: 5 }]);
	assert.deepEqual(await run(parameters, { transaction: { ...transaction, labels: [] } }), [
		{ id: 't-1', amount: 5, labels: [] },
	]);
});

test('a file stays in the simplified output', async () => {
	const { output } = await runNode(
		{ ...get, simplify: true, download: true },
		{
			version: 3.1,
			respond: ({ path }) =>
				path.startsWith('attachments/')
					? { attachment: { url: 'https://files.test/1', file_name: 'a.pdf', file_content_type: 'application/pdf' } }
					: { client_invoice: { ...invoice, attachment_id: 'a-1' } },
		},
	);
	assert.deepEqual(output[0].json, { ...short, attachment_id: 'a-1' });
	assert.equal(output[0].binary.data.fileName, 'a.pdf');
});

test('only operations that read entries can be simplified, and it is off by default', () => {
	const fields = nodes[3.1].description.properties.filter(({ name }) => name === 'simplify');
	assert.ok(fields.length > 20);
	for (const { default: fallback, displayOptions } of fields) {
		assert.equal(fallback, false);
		assert.match(displayOptions.show.operation[0], /^get(All)?$/);
	}
});
