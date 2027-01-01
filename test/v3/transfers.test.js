const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runNode, wrapError } = require('./helpers');

const transfer = {
	authentication: 'oAuth2',
	resource: 'transfer',
	operation: 'create',
	bankAccountId: 'account-1',
	payee: 'details',
	payeeName: 'Acme GmbH',
	payeeIban: 'DE89 3704 0044 0532 0130 00',
	amount: '12.50',
	reference: 'Invoice 1',
	idempotencyKey: 'invoice-1',
};

const APPROVAL = 'X-Qonto-Sca-Session-Token';

/** Qonto with a result of the name check and, if `decisions` is given, an approval in the app. */
function createQonto({ result = 'MATCH', matchedName, decisions } = {}) {
	return ({ path, method, headers }) => {
		if (path === 'sepa/beneficiaries/b-1') {
			return { beneficiary: { id: 'b-1', name: 'Known', iban: 'DE02120300000000202051' } };
		}
		if (path === 'sepa/verify_payee') {
			return {
				match_result: `MATCH_RESULT_${result}`,
				matched_name: matchedName,
				proof_token: { token: 'proof' },
			};
		}
		if (path === 'sca_sessions/session-1') return { result: decisions.shift() };
		assert.equal(method, 'POST');
		if (decisions && !headers[APPROVAL]) {
			throw Object.assign(wrapError(428, []), {
				response: { status: 428, data: { message: 'SCA required', sca_session_token: 'session-1' } },
			});
		}
		return { transfer: { id: 't-1', status: 'pending' } };
	};
}

const sent = (requests) => requests.filter(({ path }) => path === 'sepa/transfers');

test('a transfer is sent after the name of the payee was checked', async () => {
	const { requests, output } = await runNode(
		{
			...transfer,
			additionalFields: { scheduledDate: '2027-02-01', attachmentIds: 'a, b', note: '' },
		},
		{ respond: createQonto() },
	);
	assert.deepEqual(
		requests.map(({ path }) => path),
		['sepa/verify_payee', 'sepa/transfers'],
	);
	assert.deepEqual(requests[0].body, {
		iban: 'DE89370400440532013000',
		beneficiary_name: 'Acme GmbH',
	});
	assert.deepEqual(requests[1].body, {
		vop_proof_token: 'proof',
		transfer: {
			beneficiary: { name: 'Acme GmbH', iban: 'DE89370400440532013000' },
			bank_account_id: 'account-1',
			amount: '12.50',
			reference: 'Invoice 1',
			scheduled_date: '2027-02-01',
			attachment_ids: ['a', 'b'],
		},
	});
	assert.equal(requests[1].headers['X-Qonto-Idempotency-Key'], 'invoice-1');
	assert.deepEqual(output[0].json, { id: 't-1', status: 'pending', payee_check: 'MATCH' });
});

test('an existing beneficiary is checked with its own name and IBAN', async () => {
	const { requests } = await runNode(
		{ ...transfer, payee: 'beneficiary', beneficiaryId: 'b-1' },
		{ respond: createQonto() },
	);
	assert.deepEqual(requests[1].body, { iban: 'DE02120300000000202051', beneficiary_name: 'Known' });
	assert.equal(requests[2].body.transfer.beneficiary_id, 'b-1');
	assert.equal(requests[2].body.transfer.beneficiary, undefined);
});

for (const [result, message] of [
	['CLOSE_MATCH', /only similar.*"Acme AG"/],
	['NO_MATCH', /does not belong to the IBAN/],
	['NOT_POSSIBLE', /could not check/],
	['UNSPECIFIED', /could not check/],
]) {
	test(`no money is sent if the name check returns ${result}`, async () => {
		const { requests, output } = await runNode(transfer, {
			respond: createQonto({ result, matchedName: 'Acme AG' }),
			continueOnFail: true,
		});
		assert.equal(sent(requests).length, 0);
		assert.match(output[0].json.error, message);
	});
}

test('a result is only accepted if the user selected it', async () => {
	const parameters = { ...transfer, acceptedResults: ['CLOSE_MATCH'] };
	const accepted = await runNode(parameters, { respond: createQonto({ result: 'CLOSE_MATCH' }) });
	assert.equal(accepted.output[0].json.payee_check, 'CLOSE_MATCH');

	const refused = await runNode(parameters, {
		respond: createQonto({ result: 'NO_MATCH' }),
		continueOnFail: true,
	});
	assert.equal(sent(refused.requests).length, 0);
});

test('a failed name check sends no money', async () => {
	const { requests } = await runNode(transfer, {
		respond: () => {
			throw wrapError(503, [
				{ code: 'GATEWAY_TIMEOUT_ERROR_RESPONDING_BANK', meta: { proof_token: { token: 'proof' } } },
			]);
		},
		continueOnFail: true,
	});
	assert.equal(requests.length, 1);
});

for (const amount of ['0', '-5', '1,50', '1.505', '']) {
	test(`the amount ${JSON.stringify(amount)} is rejected before the first request`, async () => {
		const { requests, output } = await runNode({ ...transfer, amount }, { continueOnFail: true });
		assert.equal(requests.length, 0);
		assert.match(output[0].json.error, /not a valid amount/);
	});
}

test('items that share a key send no money', async () => {
	const { requests } = await runNode([transfer, transfer], {
		respond: createQonto(),
		continueOnFail: true,
	});
	assert.equal(requests.length, 0);
});

test('the transfer is repeated unchanged after the approval in the app', async () => {
	const { requests, output } = await runNode(transfer, {
		respond: createQonto({ decisions: ['waiting', 'allow'] }),
	});
	assert.deepEqual(
		requests.map(({ path }) => path),
		[
			'sepa/verify_payee',
			'sepa/transfers',
			'sca_sessions/session-1',
			'sca_sessions/session-1',
			'sepa/transfers',
		],
	);
	const [first, second] = sent(requests);
	assert.deepEqual(first.body, second.body);
	assert.equal(second.headers[APPROVAL], 'session-1');
	assert.equal(second.headers['X-Qonto-Idempotency-Key'], 'invoice-1');
	assert.equal(output[0].json.id, 't-1');
});

test('a refused approval stops the transfer', async () => {
	const { requests, output } = await runNode(transfer, {
		respond: createQonto({ decisions: ['deny'] }),
		continueOnFail: true,
	});
	assert.equal(sent(requests).length, 1);
	assert.match(output[0].json.error, /refused/);
});

test('a missing approval stops the transfer', async () => {
	const { requests, output } = await runNode(
		{ ...transfer, approvalMinutes: 0.01 },
		{ respond: createQonto({ decisions: ['waiting'] }), continueOnFail: true },
	);
	assert.equal(sent(requests).length, 1);
	assert.match(output[0].json.error, /not approved in time/);
});

test('without waiting, the needed approval is explained', async () => {
	await assert.rejects(
		runNode({ ...transfer, approvalMinutes: 0 }, { respond: createQonto({ decisions: [] }) }),
		({ description }) => {
			assert.match(description, /confirm this action in the Qonto app/);
			return true;
		},
	);
});

test('the approval of a request also waits for the app', async () => {
	const decisions = ['allow'];
	const { requests, output } = await runNode(
		{ authentication: 'oAuth2', resource: 'request', operation: 'approve', requestId: 'r-1' },
		{
			respond: ({ path, headers }) => {
				if (path.startsWith('sca_sessions/')) return { result: decisions.shift() };
				if (!headers[APPROVAL]) {
					throw wrapError(428, [{ code: 'sca_required', meta: { sca_session_token: 'session-1' } }]);
				}
				return { request_transfer: { id: 'r-1', status: 'approved' } };
			},
		},
	);
	assert.equal(requests.length, 3);
	assert.equal(output[0].json.status, 'approved');
});

test('the name of a beneficiary is kept if only the email changes', async () => {
	const { requests } = await runNode(
		{
			authentication: 'oAuth2',
			resource: 'beneficiary',
			operation: 'update',
			beneficiaryId: 'b-1',
			updateFields: { email: 'a@b.test' },
		},
		{ respond: () => ({ beneficiary: { id: 'b-1', name: 'Known' } }) },
	);
	assert.deepEqual(requests[1].body, { beneficiary: { name: 'Known', email: 'a@b.test' } });
});
