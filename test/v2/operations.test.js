const assert = require('node:assert/strict');
const { test } = require('node:test');
const { listOperations, runNode } = require('./helpers');

const WORKING = {
	'attachmentsInATransaction/uploadAttachmentToATransaction':
		'POST transactions/test-transaction_id/attachments',
	'attachmentsInATransaction/listAttachmentsInATransaction': 'GET transactions/test-id/attachments',
	'attachmentsInATransaction/removeAllAttachmentsFromATransaction':
		'DELETE transactions/test-id/attachments',
	'beneficiaries/listBeneficiaries': 'GET beneficiaries',
	'beneficiaries/showBeneficiary': 'GET beneficiaries/test-id',
	'clients/createClient': 'POST clients',
	'externalTransfers/createExternalTransfersWithCreditorData': 'POST external_transfers/checkout',
	'externalTransfers/listExternalTransfers': 'GET external_transfers',
	'externalTransfers/createAnExternalTransfer': 'POST external_transfers',
	'externalTransfers/showAnExternalTransfer': 'GET external_transfers/test-id',
	'insuranceContracts/getInsuranceContract': 'GET insurance_contracts/test-contractId',
	'internalTransactions/createInternalTransfer': 'POST internal_transfers',
	'labels/showLabel': 'GET labels/test-id',
	'memberships/listMemberships': 'GET memberships',
	'organizations/getOrganizationAndItsBank_accounts': 'GET organization',
	'requests/listRequests': 'GET requests',
	'requests/approveARequest': 'POST requests/transfers/test-id/approve',
	'requests/declineARequest': 'POST requests/transfers/test-id/decline',
	'statements/showStatement': 'GET statements/test-statementId',
	'teams/createTeam': 'POST teams',
	'transactions/listTransactions': 'GET transactions',
	'transactions/showTransaction': 'GET transactions/test-id',
};

// Operations that are offered in the editor but never reach Qonto.
// Move an entry to WORKING once it is repaired. Do not add new ones.
const KNOWN_BROKEN = new Set([
	'attachment/uploadAttachment',
	'attachment/showAttachment',
	'attachmentsInATransaction/removeAnAttachmentFromATransaction',
	'beneficiaries/untrustBeneficiaries',
	'cards/listCards',
	'cards/createNew',
	'cards/retieveCard',
	'clients/getclients',
	'clients/getListClients',
	'clientsInvoices/listInvoices',
	'clientsInvoices/createClientInvoice',
	'clientsInvoices/showClientInvoice',
	'creditNotes/getListCreditNotes',
	'creditNotes/getDetailsCreditNotes',
	'insuranceContracts/listTransactions',
	'insuranceContracts/uploadTransaction',
	'insuranceContracts/deleteUploaded',
	'labels/listLabels',
	'memberships/getMemberships',
	'memberships/createMemberships',
	'statements/listStatement',
	'suplierInvoices/getSupplierInvoices',
	'suplierInvoices/createSupplierInvoices',
	'teams/listTeams',
]);

const operations = listOperations();

test('every operation is covered by this file', () => {
	const offered = operations.map(({ resource, operation }) => `${resource}/${operation}`);
	assert.deepEqual(offered.sort(), [...Object.keys(WORKING), ...KNOWN_BROKEN].sort());
});

for (const { resource, operation } of operations) {
	const name = `${resource}/${operation}`;

	if (KNOWN_BROKEN.has(name)) {
		test(`${name} is still known to be broken`, async () => {
			const { requests } = await runNode({ resource, operation }, { continueOnFail: true });
			assert.equal(requests.length, 0, `${name} now sends a request, move it to WORKING`);
		});
		continue;
	}

	test(`${name} calls the expected endpoint`, async () => {
		const { requests } = await runNode({ resource, operation });
		assert.equal(requests.length, 1);
		const [{ method, url }] = requests;
		assert.equal(`${method} ${url.split('/v2/')[1]}`, WORKING[name]);
	});
}
