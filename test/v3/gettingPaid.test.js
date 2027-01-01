const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode } = require('./helpers');

const link = {
	authentication: 'oAuth2',
	resource: 'paymentLink',
	operation: 'createForInvoice',
	clientInvoiceId: 'i-1',
	methods: ['bank_transfer'],
};
const invoice = {
	id: 'i-1',
	number: 'R-1',
	status: 'unpaid',
	total_amount: { value: '119.00', currency: 'EUR' },
	client: { name: 'Acme GmbH' },
};
const respondWith = (current) => ({ method }) =>
	method === 'GET' ? { client_invoice: current } : { payment_link: { id: 'l-1' } };

test('a payment link takes its details from the invoice', async () => {
	const { requests, output } = await runNode(link, { respond: respondWith(invoice) });
	assert.deepEqual(requests[1].body, {
		payment_link: {
			invoice_id: 'i-1',
			invoice_number: 'R-1',
			debitor_name: 'Acme GmbH',
			amount: { value: '119.00', currency: 'EUR' },
			potential_payment_methods: ['bank_transfer'],
		},
	});
	assert.equal(output[0].json.id, 'l-1');
});

test('a payment link for a person contains the full name', async () => {
	const client = { name: null, first_name: 'Ada', last_name: 'Lovelace' };
	const { requests } = await runNode(link, { respond: respondWith({ ...invoice, client }) });
	assert.equal(requests[1].body.payment_link.debitor_name, 'Ada Lovelace');
});

for (const status of ['draft', 'paid', 'canceled']) {
	test(`no payment link is created for an invoice with the status ${status}`, async () => {
		const { requests, output } = await runNode(link, {
			respond: respondWith({ ...invoice, status }),
			continueOnFail: true,
		});
		assert.equal(requests.length, 1);
		assert.match(output[0].json.error, /nobody can pay it/);
	});
}

const rules = {
	rule: [
		{ operator: 'after', days: 7, title: 'Reminder', body: 'Please pay' },
		{ operator: 'on', days: 7, title: 'Due today', body: '' },
	],
};
const sentRules = [
	{ operator: 'after', offset_days: 7, email_title: 'Reminder', email_body: 'Please pay' },
	{ operator: 'on', email_title: 'Due today' },
];
const create = { resource: 'reminder', operation: 'create', clientId: 'c-1', sendTo: 'a@b.test', rules };
const existing = {
	id: 'r-1',
	client_id: 'c-1',
	send_to: ['old@b.test'],
	copy_to_self: true,
	rules: [
		{ id: 'x', operator: 'on', offset_days: null, email_title: 'Old', email_body: null },
		{ id: 'y', operator: 'before', offset_days: 3, email_title: 'Soon', email_body: 'Text' },
	],
};

test('reminders are created for a client without reminders', async () => {
	const { requests } = await runNode(create, {
		respond: ({ method }) => (method === 'GET' ? { reminders: [] } : { reminder: existing }),
	});
	assert.deepEqual(requests[0].qs, { filter: { client_id: 'c-1' } });
	assert.deepEqual(requests[1].body, {
		client_id: 'c-1',
		send_to: ['a@b.test'],
		copy_to_self: false,
		rules: sentRules,
	});
});

test('existing reminders are only replaced on request', async () => {
	const respond = ({ method }) =>
		method === 'GET' ? { reminders: [existing] } : { reminder: existing };
	const refused = await runNode(create, { respond, continueOnFail: true });
	assert.equal(refused.requests.length, 1);
	assert.match(refused.output[0].json.error, /already has reminders/);

	const replaced = await runNode({ ...create, replaceExisting: true }, { respond });
	assert.deepEqual(
		replaced.requests.map(({ method }) => method),
		['POST'],
	);
});

test('an update keeps the other settings of the reminders', async () => {
	const { requests } = await runNode(
		{
			resource: 'reminder',
			operation: 'update',
			reminderId: 'r-1',
			updateFields: { sendTo: 'new@b.test' },
		},
		{ respond: () => ({ reminder: existing }) },
	);
	assert.equal(requests[1].method, 'PUT');
	assert.deepEqual(requests[1].body, {
		send_to: ['new@b.test'],
		copy_to_self: true,
		rules: [
			{ operator: 'on', email_title: 'Old' },
			{ operator: 'before', offset_days: 3, email_title: 'Soon', email_body: 'Text' },
		],
	});
});

test('reminders without an email are not sent to Qonto', async () => {
	const { requests, output } = await runNode({ ...create, rules: {} }, { continueOnFail: true });
	assert.equal(requests.length, 0);
	assert.match(output[0].json.error, /between one and five/);
});
