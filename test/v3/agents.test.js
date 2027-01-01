const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resources } = require('../../dist/nodes/Qonto/v3/resources');
const { nodes, runNode } = require('./helpers');

/** Everything that moves money or gives somebody access to money. */
const LOCKED = [
	'bankAccount/close',
	'bankAccount/create',
	'beneficiary/trust',
	'bulkTransfer/create',
	'card/create',
	'card/createMany',
	'card/getDetailsUrl',
	'card/unlock',
	'card/updateLimits',
	'card/updateOptions',
	'card/updateRestrictions',
	'directDebit/create',
	'internalTransfer/create',
	'internationalBeneficiary/create',
	'internationalBeneficiary/update',
	'internationalTransfer/create',
	'membership/invite',
	'recurringInvoice/create',
	'recurringInvoice/reactivate',
	'recurringInvoice/update',
	'recurringTransfer/create',
	'request/approve',
	'transfer/create',
];

/** These have an approval or an idempotency key as well, but move no money on their own. */
const HARMLESS = [
	'beneficiary/create',
	'insuranceContract/uploadDocument',
	'request/createTransfer',
	'request/createMultiTransfer',
	'request/decline',
	'supplierInvoice/upload',
];

const operations = resources.flatMap((resource) =>
	resource.operations.map((operation) => ({ ...operation, name: `${resource.value}/${operation.value}` })),
);
/** The fields that n8n shows if the node is used as a tool, or as a normal node. */
const getFields = (isTool) =>
	nodes[3.1].description.properties.filter(
		({ displayOptions: { show, hide } = {} }) => !(isTool && hide?.['@tool']) && (isTool || !show?.['@tool']),
	);

/** How n8n runs the node for an agent in a workflow, and for an agent without one. */
const AGENTS = [{ nodeType: 'n8n-nodes-qonto.qontoTool' }, { mode: 'internal' }];

test('the operations that move money are locked for agents', () => {
	const locked = operations.filter(({ isLockedForAgents }) => isLockedForAgents).map(({ name }) => name);
	assert.deepEqual(locked.sort(), LOCKED);
});

test('no operation with an approval or an idempotency key was forgotten', () => {
	const names = operations
		.filter(({ fields }) => fields.some(({ name }) => ['approvalMinutes', 'idempotencyKey'].includes(name)))
		.map(({ name }) => name);
	assert.ok(names.length > 5);
	for (const name of names) {
		assert.ok([...LOCKED, ...HARMLESS].includes(name), `${name} is open to agents`);
	}
});

test('an agent is offered all other operations', () => {
	const getOffered = (isTool) =>
		getFields(isTool)
			.filter(({ name }) => name === 'operation')
			.flatMap(({ options, default: selected, displayOptions }) => {
				assert.ok(options.some(({ value }) => value === selected));
				return options.map(({ value }) => `${displayOptions.show.resource[0]}/${value}`);
			})
			.sort();
	const all = operations.map(({ name }) => name).sort();
	assert.deepEqual(getOffered(true), all.filter((name) => !LOCKED.includes(name)));
	assert.deepEqual(getOffered(false), all);

	const getResources = (isTool) => {
		const [field, ...others] = getFields(isTool).filter(({ name }) => name === 'resource');
		assert.equal(others.length, 0);
		return field.options.map(({ value }) => value);
	};
	assert.ok(getResources(false).includes('internalTransfer'));
	assert.ok(!getResources(true).includes('internalTransfer'));
});

for (const name of LOCKED) {
	test(`${name} sends nothing for an agent`, async () => {
		const [resource, operation] = name.split('/');
		for (const agent of AGENTS) {
			let requests = 0;
			const run = runNode(
				{ authentication: 'oAuth2', resource, operation },
				{ version: 3.1, ...agent, continueOnFail: true, respond: () => requests++ },
			);
			await assert.rejects(run, /AI agents cannot use/);
			assert.equal(requests, 0);
		}
	});
}

test('an agent can use the other operations', async () => {
	for (const agent of AGENTS) {
		const { output } = await runNode(
			{ resource: 'client', operation: 'get', clientId: 'c-1' },
			{ version: 3.1, ...agent, respond: () => ({ client: { id: 'c-1' } }) },
		);
		assert.equal(output[0].json.id, 'c-1');
	}
});

test('only version 3.1 is a tool', () => {
	assert.equal(nodes[3.1].description.usableAsTool, true);
	assert.equal(nodes[3].description.usableAsTool, undefined);
});

test('an agent cannot let Qonto collect an invoice by direct debit', async () => {
	const otherFields = '{"payment_methods": {"iban": "DE89370400440532013000", "direct\\u005fdebit": {"mandate_id": "m-1"}}}';
	const invoice = {
		resource: 'clientInvoice',
		clientInvoiceId: 'i-1',
		issueDate: '2027-01-01',
		dueDate: '2027-01-31',
		itemsSource: 'json',
		itemsJson: '[{}]',
		additionalFields: { otherFields },
		updateFields: { otherFields },
	};
	const draft = { id: 'i-1', payment_methods: [{ type: 'direct_debit', mandate_id: 'm-1' }] };
	for (const operation of ['create', 'update', 'finalize']) {
		const run = async (agent) => {
			const { requests, output } = await runNode(
				{ ...invoice, operation },
				{ version: 3.1, ...agent, continueOnFail: true, respond: () => ({ client_invoice: draft }) },
			);
			return [requests.filter(({ method }) => method !== 'GET').length, output[0].json.error];
		};
		for (const agent of AGENTS) {
			assert.deepEqual(await run(agent), [0, 'AI agents cannot collect an invoice by direct debit'], operation);
		}
		assert.deepEqual(await run({}), [1, undefined], operation);
	}
});

test('an agent can finalize an invoice without a mandate', async () => {
	const { requests } = await runNode(
		{ resource: 'clientInvoice', operation: 'finalize', clientInvoiceId: 'i-1' },
		{ version: 3.1, ...AGENTS[0], respond: () => ({ client_invoice: { payment_methods: [{ type: 'transfer' }] } }) },
	);
	assert.deepEqual(requests.map(({ path }) => path), ['client_invoices/i-1', 'client_invoices/i-1/finalize']);
});
