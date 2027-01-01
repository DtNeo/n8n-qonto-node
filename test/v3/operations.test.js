const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resources } = require('../../dist/nodes/Qonto/v3/resources');
const { listOperations, runNode } = require('./helpers');

/** Operations that Qonto does not allow with an API key. */
const needsOAuth2 = (resource, operation) =>
	resources
		.find(({ value }) => value === resource)
		.operations.find(({ value }) => value === operation).needsOAuth2;

const list = (key, entry = { id: '1' }) => ({
	[key]: [entry],
	meta: { current_page: 1, total_pages: 1 },
});
const page = { page: 1, per_page: 50 };

/** One item of an invoice, credit note or quote as entered in the editor, and as Qonto expects it. */
const documentItems = {
	items: {
		item: [
			{
				title: 'Consulting',
				description: '',
				quantity: 2,
				unit: 'hour',
				unitPrice: 99.9,
				vatRate: 19,
				vatExemptionReason: 'ignored',
				discountType: 'percentage',
				discountValue: 7.5,
			},
		],
	},
};
const documentItem = {
	title: 'Consulting',
	quantity: '2',
	unit: 'hour',
	unit_price: { value: '99.9', currency: 'EUR' },
	vat_rate: '0.19',
	discount: { type: 'percentage', value: '0.075' },
};

/** For each operation: the documented request, the response of Qonto and the expected output. */
const OPERATIONS = {
	'attachment/getAll': {
		request: 'GET transactions/test-transactionId/attachments',
		query: page,
		response: list('attachments'),
	},
	'attachment/get': { request: 'GET attachments/test-attachmentId', response: { attachment: { id: '1' } } },
	'attachment/upload': { request: 'POST attachments', response: { attachment: { id: '1' } } },
	'attachment/uploadToTransaction': {
		request: 'POST transactions/test-transactionId/attachments',
		response: '',
		output: { success: true, transaction_id: 'test-transactionId' },
	},
	'attachment/remove': {
		request: 'DELETE transactions/test-transactionId/attachments/test-attachmentId',
		response: '',
		output: {
			success: true,
			transaction_id: 'test-transactionId',
			attachment_id: 'test-attachmentId',
		},
	},
	'attachment/removeAll': {
		request: 'DELETE transactions/test-transactionId/attachments',
		response: '',
		output: { success: true, transaction_id: 'test-transactionId' },
	},
	'bankAccount/getAll': { request: 'GET bank_accounts', query: page, response: list('bank_accounts') },
	'bankAccount/get': {
		request: 'GET bank_accounts/test-bankAccountId',
		response: { bank_account: { id: '1' } },
	},
	'bankAccount/downloadIbanCertificate': {
		request: 'GET bank_accounts/test-bankAccountId/iban_certificate',
		response: Buffer.from('pdf'),
		output: { bank_account_id: 'test-bankAccountId' },
	},
	'beneficiary/getAll': {
		parameters: { filters: { ibans: 'de89 3704, FR76', trusted: false, statuses: ['validated'] } },
		request: 'GET sepa/beneficiaries',
		query: {
			...page,
			iban: ['DE893704', 'FR76'],
			trusted: false,
			status: ['validated'],
			sort_by: 'updated_at:desc',
		},
		response: list('beneficiaries'),
	},
	'beneficiary/get': {
		request: 'GET sepa/beneficiaries/test-beneficiaryId',
		response: { beneficiary: { id: '1' } },
	},
	'beneficiary/create': {
		parameters: { iban: 'DE89 3704', additionalFields: { email: 'a@b.test', bic: '' } },
		request: 'POST sepa/beneficiaries',
		body: { beneficiary: { name: 'test-name', iban: 'DE893704', email: 'a@b.test' } },
		response: { beneficiary: { id: '1' } },
	},
	'beneficiary/update': {
		parameters: { updateFields: { name: 'New' } },
		request: 'PATCH sepa/beneficiaries/test-beneficiaryId',
		body: { beneficiary: { name: 'New' } },
		response: { beneficiary: { id: '1' } },
	},
	'beneficiary/delete': {
		request: 'DELETE sepa/beneficiaries/test-beneficiaryId',
		response: '',
		output: { deleted: true, id: 'test-beneficiaryId' },
	},
	'beneficiary/trust': {
		parameters: { beneficiaryIds: 'a, b' },
		request: 'PATCH sepa/beneficiaries/trust',
		body: { ids: ['a', 'b'] },
		response: { beneficiaries: [{ id: '1' }] },
	},
	'beneficiary/untrust': {
		request: 'PATCH sepa/beneficiaries/untrust',
		body: { ids: ['test-beneficiaryIds'] },
		response: { beneficiaries: [{ id: '1' }] },
	},
	'client/getAll': {
		parameters: { filters: { name: 'acme', updatedAfter: '2027-01-01T00:00:00Z' } },
		request: 'GET clients',
		query: {
			...page,
			filter: { name: 'acme', updated_at_from: '2027-01-01T00:00:00.000Z' },
			sort_by: 'name:asc',
		},
		response: list('clients'),
	},
	'client/get': { request: 'GET clients/test-clientId', response: { client: { id: '1' } } },
	'client/create': {
		parameters: {
			kind: 'freelancer',
			details: { email: 'a@b.test', extraEmails: 'c@d.test, ', billingCity: 'Berlin', locale: 'DE' },
		},
		request: 'POST clients',
		body: {
			kind: 'freelancer',
			first_name: 'test-firstName',
			last_name: 'test-lastName',
			email: 'a@b.test',
			extra_emails: ['c@d.test'],
			billing_address: { city: 'Berlin' },
			locale: 'DE',
		},
		response: { client: { id: '1' } },
	},
	'client/delete': {
		request: 'DELETE clients/test-clientId',
		response: '',
		output: { deleted: true, id: 'test-clientId' },
	},
	'clientInvoice/getAll': {
		parameters: {
			filters: { statuses: ['unpaid'], dueBefore: '2026-12-31T23:30:00Z', includeImported: true },
		},
		request: 'GET client_invoices',
		query: {
			...page,
			filter: { status: ['unpaid'], due_date_to: '2027-01-01' },
			exclude_imported: false,
			sort_by: 'created_at:desc',
		},
		response: list('client_invoices'),
	},
	'clientInvoice/get': {
		request: 'GET client_invoices/test-clientInvoiceId',
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/create': {
		parameters: {
			...documentItems,
			issueDate: '2026-12-31T23:30:00Z',
			dueDate: '2027-01-15',
			iban: 'DE89 3704 0044 0532 0130 00',
			additionalFields: {
				header: 'Hello',
				performanceStart: '2026-12-01',
				discount: { values: { discountType: 'absolute', discountValue: 5 } },
				otherFields: '{"stamp_duty_amount":"2.00"}',
			},
		},
		request: 'POST client_invoices',
		body: {
			client_id: 'test-clientId',
			status: 'draft',
			issue_date: '2027-01-01',
			due_date: '2027-01-15',
			currency: 'EUR',
			payment_methods: { iban: 'DE89370400440532013000' },
			items: [documentItem],
			header: 'Hello',
			performance_start_date: '2026-12-01',
			discount: { type: 'absolute', value: '5' },
			stamp_duty_amount: '2.00',
		},
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/update': {
		parameters: { updateFields: { dueDate: '2027-02-01', iban: 'DE89 3704' } },
		request: 'PATCH client_invoices/test-clientInvoiceId',
		body: { due_date: '2027-02-01', payment_methods: { iban: 'DE893704' } },
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/finalize': {
		request: 'POST client_invoices/test-clientInvoiceId/finalize',
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/send': {
		parameters: { sendTo: 'a@b.test, c@d.test' },
		request: 'POST client_invoices/test-clientInvoiceId/send',
		body: { send_to: ['a@b.test', 'c@d.test'], copy_to_self: true, email_title: 'test-emailTitle' },
		response: '',
		output: { success: true, id: 'test-clientInvoiceId', sent_to: ['a@b.test', 'c@d.test'] },
	},
	'clientInvoice/sendByEInvoice': {
		request: 'POST client_invoices/test-clientInvoiceId/send_by_einvoice',
		response: '',
		output: { success: true, id: 'test-clientInvoiceId' },
	},
	'clientInvoice/markAsPaid': {
		parameters: { paymentDate: '2026-12-31T23:30:00Z' },
		request: 'POST client_invoices/test-clientInvoiceId/mark_as_paid',
		body: { paid_at: '2027-01-01' },
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/unmarkAsPaid': {
		request: 'POST client_invoices/test-clientInvoiceId/unmark_as_paid',
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/cancel': {
		request: 'POST client_invoices/test-clientInvoiceId/mark_as_canceled',
		response: { client_invoice: { id: '1' } },
	},
	'clientInvoice/delete': {
		request: 'DELETE client_invoices/test-clientInvoiceId',
		response: '',
		output: { deleted: true, id: 'test-clientInvoiceId' },
	},
	'clientInvoice/import': {
		request: 'POST client_invoices/bulk',
		response: { client_invoices: [{ id: '1' }] },
	},
	'clientInvoice/uploadFile': { request: 'POST client_invoices/uploads', response: { data: { id: '1' } } },
	'clientInvoice/getUpload': {
		request: 'GET client_invoices/uploads/test-uploadId',
		response: { data: { id: '1' } },
	},
	'creditNote/getAll': {
		parameters: { filters: { createdAfter: '2027-01-01T00:00:00Z' } },
		request: 'GET credit_notes',
		query: {
			...page,
			filter: { created_at_from: '2027-01-01T00:00:00.000Z' },
			sort_by: 'created_at:desc',
		},
		response: list('credit_notes'),
	},
	'creditNote/get': {
		request: 'GET credit_notes/test-creditNoteId',
		response: { credit_note: { id: '1' } },
	},
	'creditNote/create': {
		parameters: { ...documentItems, issueDate: '2027-01-02' },
		request: 'POST credit_notes',
		body: {
			invoice_id: 'test-clientInvoiceId',
			issue_date: '2027-01-02',
			reason: 'test-reason',
			currency: 'EUR',
			items: [{ ...documentItem, quantity: '-2' }],
		},
		response: { credit_note: { id: '1' } },
	},
	'creditNote/download': {
		request: 'GET credit_notes/test-creditNoteId/file',
		response: Buffer.from('pdf'),
		output: { credit_note_id: 'test-creditNoteId' },
	},
	'creditNote/send': {
		request: 'POST credit_notes/test-creditNoteId/send',
		response: '',
		output: { success: true, id: 'test-creditNoteId', sent_to: ['test-sendTo'] },
	},
	'product/getAll': {
		parameters: { filters: { type: 'good' } },
		request: 'GET products',
		query: { ...page, filter: { type: 'good' }, sort_by: 'title:asc' },
		response: list('products'),
	},
	'product/get': { request: 'GET products/test-productId', response: { product: { id: '1' } } },
	'product/create': {
		parameters: { unitPrice: 9.5, vatRate: 7, additionalFields: { unit: 'hour' } },
		request: 'POST products',
		body: {
			title: 'test-title',
			type: 'service',
			unit_price: { value: '9.5', currency: 'EUR' },
			vat_rate: '0.07',
			unit: 'hour',
		},
		response: { product: { id: '1' } },
	},
	'product/delete': {
		request: 'DELETE products/test-productId',
		response: '',
		output: { deleted: true, id: 'test-productId' },
	},
	'quote/getAll': {
		parameters: { filters: { statuses: ['approved'] } },
		request: 'GET quotes',
		query: { ...page, filter: { status: ['approved'] }, sort_by: 'created_at:desc' },
		response: list('quotes'),
	},
	'quote/get': { request: 'GET quotes/test-quoteId', response: { quote: { id: '1' } } },
	'quote/create': {
		parameters: { ...documentItems, issueDate: '2027-01-02', expiryDate: '2027-02-02' },
		request: 'POST quotes',
		body: {
			client_id: 'test-clientId',
			issue_date: '2027-01-02',
			expiry_date: '2027-02-02',
			terms_and_conditions: 'test-terms',
			currency: 'EUR',
			items: [{ ...documentItem, currency: 'EUR' }],
		},
		response: { quote: { id: '1' } },
	},
	'quote/update': {
		parameters: { updateFields: { terms: 'New' }, replaceItems: true, ...documentItems },
		request: 'PATCH quotes/test-quoteId',
		body: {
			terms_and_conditions: 'New',
			currency: 'EUR',
			items: [{ ...documentItem, currency: 'EUR' }],
		},
		response: { quote: { id: '1' } },
	},
	'quote/delete': {
		request: 'DELETE quotes/test-quoteId',
		response: '',
		output: { deleted: true, id: 'test-quoteId' },
	},
	'quote/send': {
		request: 'POST quotes/test-quoteId/send',
		response: '',
		output: { success: true, id: 'test-quoteId', sent_to: ['test-sendTo'] },
	},
	'internalTransfer/create': {
		parameters: { amount: '12.50' },
		request: 'POST internal_transfers',
		body: {
			internal_transfer: {
				debit_iban: 'test-debitIban',
				credit_iban: 'test-creditIban',
				reference: 'test-reference',
				amount: '12.50',
				currency: 'EUR',
			},
		},
		response: { internal_transfer: { id: '1' } },
	},
	'label/getAll': { request: 'GET labels', query: page, response: list('labels') },
	'label/get': { request: 'GET labels/test-labelId', response: { label: { id: '1' } } },
	'membership/getAll': { request: 'GET memberships', query: page, response: list('memberships') },
	'organization/get': {
		request: 'GET organization',
		query: { include_external_accounts: false },
		response: { organization: { id: '1' } },
	},
	'request/getAll': {
		request: 'GET requests',
		query: { ...page, sort_by: 'created_at:desc' },
		response: list('requests'),
	},
	'request/createTransfer': {
		parameters: { amount: '12.50', payeeIban: 'de89 3704 0044 0532 0130 00', additionalFields: { scheduledDate: '2027-02-01' } },
		request: 'POST requests/transfers',
		body: {
			request_transfer: {
				credit_account_name: 'test-payeeName',
				credit_iban: 'DE89370400440532013000',
				credit_account_currency: 'EUR',
				amount: '12.50',
				currency: 'EUR',
				reference: 'test-reference',
				note: 'test-note',
				scheduled_date: '2027-02-01',
			},
		},
		response: { request_transfer: { id: '1' } },
	},
	'request/approve': {
		parameters: { debitIban: 'DE89 3704' },
		request: 'POST requests/transfers/test-requestId/approve',
		body: { debit_iban: 'DE893704' },
		response: { request_transfer: { id: '1' } },
	},
	'request/decline': {
		parameters: { requestType: 'virtual_cards' },
		request: 'POST requests/virtual_cards/test-requestId/decline',
		body: { declined_note: 'test-declinedNote' },
		response: { request_virtual_card: { id: '1' } },
	},
	'statement/getAll': {
		request: 'GET statements',
		query: { ...page, sort_by: 'period:desc' },
		response: list('statements'),
	},
	'statement/get': { request: 'GET statements/test-statementId', response: { statement: { id: '1' } } },
	'supplier/getAll': {
		request: 'POST suppliers/search',
		body: {
			filter: {},
			sort: { field: 'name', direction: 'asc' },
			pagination: { page: 1, per_page: 50 },
		},
		response: list('suppliers'),
	},
	'supplier/get': { request: 'GET suppliers/test-supplierId', response: { id: '1' } },
	'supplier/create': {
		parameters: { details: { iban: 'DE89 3704 0044 0532 0130 00', city: 'Berlin', email: '' } },
		request: 'POST suppliers',
		body: {
			supplier: {
				name: 'test-supplierName',
				address: { city: 'Berlin' },
				payment_details: { iban: 'DE89370400440532013000' },
			},
		},
		response: { supplier: { id: '1' } },
	},
	'supplierInvoice/getAll': {
		parameters: {
			filters: { status: 'to_pay', supplierIds: 'a, b', createdAfter: '2027-01-01T00:00:00Z' },
		},
		request: 'GET supplier_invoices',
		query: {
			...page,
			filter: {
				status: 'to_pay',
				supplier_id: ['a', 'b'],
				created_at_from: '2027-01-01T00:00:00.000Z',
			},
			sort_by: 'created_at:desc',
		},
		response: list('supplier_invoices'),
	},
	'supplierInvoice/get': {
		request: 'GET supplier_invoices/test-supplierInvoiceId',
		response: { supplier_invoice: { id: '1' } },
	},
	'supplierInvoice/upload': {
		request: 'POST supplier_invoices/bulk',
		response: { supplier_invoices: [{ id: '1' }], errors: [] },
	},
	'supplierInvoice/markAsPaid': {
		parameters: { paymentDate: '2026-12-31T23:30:00Z' },
		request: 'POST supplier_invoices/test-supplierInvoiceId/mark_as_paid',
		body: { supplier_invoice: { payment_date: '2027-01-01' } },
		response: { id: '1' },
	},
	'supplierInvoice/unmarkAsPaid': {
		request: 'POST supplier_invoices/test-supplierInvoiceId/unmark_as_paid',
		response: { id: '1' },
	},
	'supplierInvoice/reject': {
		request: 'POST supplier_invoices/test-supplierInvoiceId/reject',
		body: { supplier_invoice: { declined_note: 'test-declinedNote' } },
		response: { id: '1' },
	},
	'transfer/getAll': {
		parameters: {
			filters: { beneficiaryIds: 'a', scheduledAfter: '2026-12-31T23:30:00Z', statuses: ['settled'] },
		},
		request: 'GET sepa/transfers',
		query: {
			...page,
			status: ['settled'],
			beneficiary_ids: ['a'],
			scheduled_date_from: '2027-01-01',
			sort_by: 'updated_at:desc',
		},
		response: list('transfers'),
	},
	'transfer/get': {
		request: 'GET sepa/transfers/test-transferId',
		response: { transfer: { id: '1' } },
	},
	'transfer/cancel': {
		request: 'POST sepa/transfers/test-transferId/cancel',
		response: '',
		output: { success: true, id: 'test-transferId' },
	},
	'transfer/downloadProof': {
		request: 'POST sepa/transfers/test-transferId/download_proof',
		response: Buffer.from('pdf'),
		output: { transfer_id: 'test-transferId' },
	},
	'transfer/verifyPayee': {
		parameters: { payeeName: 'Jon', payeeIban: 'de89 3704' },
		request: 'POST sepa/verify_payee',
		body: { iban: 'DE893704', beneficiary_name: 'Jon' },
		response: {
			match_result: 'MATCH_RESULT_CLOSE_MATCH',
			matched_name: 'John',
			proof_token: { token: 'proof' },
		},
		output: { result: 'CLOSE_MATCH', matched_name: 'John', proof_token: 'proof' },
	},
	'transaction/getAll': {
		request: 'GET transactions',
		query: { ...page, bank_account_id: 'test-bankAccountId', sort_by: 'settled_at:desc' },
		response: list('transactions'),
	},
	'transaction/get': {
		request: 'GET transactions/test-transactionId',
		query: { includes: [] },
		response: { transaction: { id: '1' } },
	},
	'transaction/getLinked': {
		request: 'GET transactions/test-transactionId/child_transaction_links',
		query: { ...page, link_types: [] },
		response: list('links'),
	},
	'bankAccount/create': {
		request: 'POST bank_accounts',
		body: { bank_account: { name: 'test-name' } },
		response: { bank_account: { id: '1' } },
	},
	'bankAccount/update': {
		request: 'PATCH bank_accounts/test-bankAccountId',
		body: { bank_account: { name: 'test-name' } },
		response: { bank_account: { id: '1' } },
	},
	'bankAccount/close': {
		request: 'POST bank_accounts/test-bankAccountId/close',
		response: { bank_account: { id: '1' } },
	},
	'cashFlowCategory/getAll': {
		parameters: { limit: 1 },
		request: 'GET cash_flow_categories',
		response: { cash_flow_categories: [{ id: '1' }, { id: '2' }] },
	},
	'cashFlowCategory/create': {
		request: 'POST cash_flow_categories',
		body: { name: 'test-name', type: 'CATEGORY_TYPE_OUTFLOW' },
		response: { cash_flow_category: { id: '1' } },
	},
	'cashFlowCategory/createSubcategory': {
		request: 'POST cash_flow_categories/test-categoryId/subcategories',
		body: { name: 'test-name' },
		response: { cash_flow_subcategory: { id: '1' } },
	},
	'cashFlowCategory/update': {
		parameters: { updateFields: { name: 'New' } },
		request: 'PATCH cash_flow_categories/test-categoryId',
		body: { name: 'New' },
		response: { cash_flow_subcategory: { id: '1' } },
	},
	'cashFlowCategory/delete': {
		request: 'DELETE cash_flow_categories/test-categoryId',
		response: '',
		output: { deleted: true, id: 'test-categoryId' },
	},
	'cashFlowCategory/assign': {
		parameters: { transactionIds: 'a, b' },
		request: 'POST cash_flow_categories/assignments',
		body: { transaction_ids: ['a', 'b'], category_id: 'test-categoryId' },
		response: { transaction_ids: ['a', 'b'], category_id: 'c' },
		output: { transaction_ids: ['a', 'b'], category_id: 'c' },
	},
	'cashFlowCategory/unassign': {
		request: 'POST cash_flow_categories/unassignments',
		body: { transaction_ids: ['test-transactionIds'] },
		response: { transaction_ids: ['a'] },
		output: { transaction_ids: ['a'] },
	},
	'cashFlowScenario/getAll': {
		request: 'GET cash_flow_scenarios',
		response: { cash_flow_scenarios: [{ id: '1' }] },
	},
	'cashFlowScenario/create': {
		request: 'POST cash_flow_scenarios',
		body: { name: 'test-name', color: 'SCENARIO_COLOR_ORANGE' },
		response: { cash_flow_scenario: { id: '1' } },
	},
	'cashFlowScenario/update': {
		parameters: { updateFields: { color: 'SCENARIO_COLOR_RED' } },
		request: 'PATCH cash_flow_scenarios/test-scenarioId',
		body: { color: 'SCENARIO_COLOR_RED' },
		response: { cash_flow_scenario: { id: '1' } },
	},
	'cashFlowScenario/delete': {
		request: 'DELETE cash_flow_scenarios/test-scenarioId',
		response: '',
		output: { deleted: true, id: 'test-scenarioId' },
	},
	'cashFlowTarget/getAll': {
		parameters: { filters: { from: '2026-12-31T23:30:00Z', to: '2027-06-01', scenarioId: 's' } },
		request: 'GET cash_flow_targets',
		query: { ...page, scenario_id: 's', from_year: 2027, from_month: 1, to_year: 2027, to_month: 6 },
		response: list('cash_flow_targets'),
	},
	'cashFlowTarget/upsert': {
		parameters: { month: '2027-03-15', amount: '500' },
		request: 'PUT cash_flow_targets',
		body: {
			targets: [
				{
					category_id: 'test-categoryId',
					year: 2027,
					month: 3,
					amount: { value: '500', currency: 'EUR' },
				},
			],
		},
		response: { cash_flow_targets: [{ id: '1' }] },
	},
	'cashFlowTarget/delete': {
		parameters: { month: '2027-03-15', scenarioId: 's' },
		request: 'DELETE cash_flow_targets',
		query: { scenario_id: 's', category_id: 'test-categoryId', year: 2027, month: 3 },
		response: '',
		output: { deleted: true, scenario_id: 's', category_id: 'test-categoryId', year: 2027, month: 3 },
	},
	'invoicingSettings/get': { request: 'GET settings', response: { settings: { id: '1' } } },
	'invoicingSettings/update': {
		parameters: { updateFields: { expected_date_enabled: false } },
		request: 'PUT settings',
		body: { expected_date_enabled: false },
		response: { settings: { id: '1' } },
	},
	'invoicingSettings/getEInvoicing': {
		request: 'GET einvoicing/settings',
		response: { sending_status: 'enabled' },
		output: { sending_status: 'enabled' },
	},
	'membership/getOwn': { request: 'GET membership', response: { membership: { id: '1' } } },
	'membership/invite': {
		request: 'POST memberships/invite_employee_or_accountant',
		body: {
			membership: {
				email: 'test-email',
				first_name: 'test-firstName',
				last_name: 'test-lastName',
				role: 'employee',
			},
		},
		response: { membership: { id: '1' } },
	},
	'team/getAll': { request: 'GET teams', query: page, response: list('teams') },
	'team/create': {
		request: 'POST teams',
		body: { name: 'test-name' },
		response: { team: { id: '1' } },
	},
	'team/update': {
		request: 'PATCH teams/test-teamId',
		body: { name: 'test-name' },
		response: { team: { id: '1' } },
	},
	'paymentLink/getAll': {
		parameters: { filters: { statuses: ['open'] } },
		request: 'GET payment_links',
		query: { ...page, status: ['open'], sort_by: 'expiration_date:desc' },
		response: list('payment_links'),
	},
	'paymentLink/get': { request: 'GET payment_links/test-paymentLinkId', response: { id: '1' } },
	'paymentLink/createForItems': {
		parameters: {
			items: {
				item: [{ title: 'Ticket', type: 'good', description: '', quantity: 2, unitPrice: 9.5, vatRate: 7 }],
			},
		},
		request: 'POST payment_links',
		body: {
			payment_link: {
				items: [
					{
						title: 'Ticket',
						type: 'good',
						quantity: 2,
						unit_price: { value: '9.5', currency: 'EUR' },
						vat_rate: '0.07',
					},
				],
				reusable: false,
				potential_payment_methods: ['credit_card'],
			},
		},
		response: { payment_link: { id: '1' } },
	},
	'paymentLink/deactivate': {
		request: 'PATCH payment_links/test-paymentLinkId/deactivate',
		response: { id: '1' },
	},
	'paymentLink/getPayments': {
		request: 'GET payment_links/test-paymentLinkId/payments',
		query: { ...page, sort_by: 'creation_date:desc' },
		response: list('payments'),
	},
	'paymentLink/getMethods': {
		request: 'GET payment_links/payment_methods',
		response: { payment_link_payment_methods: [{ id: '1' }] },
	},
	'paymentLink/getStatus': {
		request: 'GET payment_links/organizations/me',
		response: { status: 'onboarded' },
		output: { status: 'onboarded' },
	},
	'reminder/getAll': {
		parameters: { filters: { clientIds: 'a, b' } },
		request: 'GET reminders',
		query: { ...page, filter: { client_id: 'a,b' } },
		response: list('reminders'),
	},
	'reminder/get': { request: 'GET reminders/test-reminderId', response: { reminder: { id: '1' } } },
	'reminder/delete': {
		request: 'DELETE reminders/test-reminderId',
		response: '',
		output: { deleted: true, id: 'test-reminderId' },
	},
	'card/getAll': {
		parameters: { filters: { statuses: ['live'], holderIds: ['m'], search: 'ada' } },
		request: 'GET cards',
		query: { ...page, query: 'ada', statuses: ['live'], holder_ids: ['m'], sort_by: 'status:asc' },
		response: list('cards'),
	},
	'card/get': {
		parameters: { cardId: '1' },
		request: 'GET cards',
		query: { ids: ['1'] },
		response: { cards: [{ id: '1' }] },
	},
	'card/updateLimits': {
		parameters: { updateFields: { monthlyLimit: 500, dailyLimit: 100, transactionLimit: 0 } },
		request: 'PATCH cards/test-cardId/limits',
		body: {
			card: {
				payment_monthly_limit: 500,
				payment_daily_limit_option: true,
				payment_daily_limit: 100,
				payment_transaction_limit_option: false,
			},
		},
		response: { card: { id: '1' } },
	},
	'card/updateRestrictions': {
		parameters: { updateFields: { categories: [] } },
		request: 'PATCH cards/test-cardId/restrictions',
		body: { card: { categories: [] } },
		response: { card: { id: '1' } },
	},
	'card/updateNickname': {
		request: 'PATCH cards/test-cardId/nickname',
		body: { card: { nickname: 'test-nickname' } },
		response: { card: { id: '1' } },
	},
	'card/lock': { request: 'PUT cards/test-cardId/lock', response: { card: { id: '1' } } },
	'card/unlock': { request: 'PUT cards/test-cardId/unlock', response: { card: { id: '1' } } },
	'card/lost': { request: 'PUT cards/test-cardId/lost', response: { card: { id: '1' } } },
	'card/stolen': { request: 'PUT cards/test-cardId/stolen', response: { card: { id: '1' } } },
	'card/discard': { request: 'PUT cards/test-cardId/discard', response: { card: { id: '1' } } },
	'card/getDetailsUrl': {
		request: 'GET cards/test-cardId/data_view',
		response: { iframe_url: 'https://cards.test/1' },
		output: { iframe_url: 'https://cards.test/1' },
	},
	'card/getAppearances': {
		request: 'GET cards/appearances',
		response: { card_type_appearances: [{ id: '1' }] },
	},
	'request/createVirtualCard': {
		parameters: { amount: '200' },
		request: 'POST requests/virtual_cards',
		body: {
			request_virtual_card: {
				card_level: 'virtual',
				payment_monthly_limit: '200',
				note: 'test-note',
			},
		},
		response: { request_virtual_card: { id: '1' } },
	},
	'request/createFlashCard': {
		parameters: { amount: '200', expiresAt: '2027-02-01T12:00:00Z' },
		request: 'POST requests/flash_cards',
		body: {
			request_flash_card: {
				payment_lifespan_limit: '200',
				pre_expires_at: '2027-02-01T12:00:00.000Z',
				note: 'test-note',
			},
		},
		response: { request_flash_card: { id: '1' } },
	},
	'bulkTransfer/getAll': {
		request: 'GET sepa/bulk_transfers',
		query: page,
		response: list('bulk_transfers'),
	},
	'bulkTransfer/get': {
		request: 'GET sepa/bulk_transfers/test-bulkTransferId',
		response: { bulk_transfer: { id: '1' } },
	},
	'recurringTransfer/getAll': {
		request: 'GET sepa/recurring_transfers',
		query: page,
		response: list('recurring_transfers'),
	},
	'recurringTransfer/get': {
		request: 'GET sepa/recurring_transfers/test-recurringTransferId',
		response: { recurring_transfer: { id: '1' } },
	},
	'recurringTransfer/cancel': {
		request: 'POST sepa/recurring_transfers/test-recurringTransferId/cancel',
		response: '',
		output: { success: true, id: 'test-recurringTransferId' },
	},
	'insuranceContract/get': {
		request: 'GET insurance_contracts/test-insuranceContractId',
		response: { insurance_contract: { id: '1' } },
	},
	'insuranceContract/create': {
		parameters: { additionalFields: { price: 99.5, start_date: '2026-12-31T23:30:00Z', type: '' } },
		request: 'POST insurance_contracts',
		body: {
			insurance_contract: {
				name: 'test-name',
				start_date: '2027-01-01',
				price: { value: '99.5', currency: 'EUR' },
			},
		},
		response: { insurance_contract: { id: '1' } },
	},
	'insuranceContract/update': {
		parameters: { updateFields: { status: 'expired' } },
		request: 'PATCH insurance_contracts/test-insuranceContractId',
		body: { insurance_contract: { status: 'expired' } },
		response: { insurance_contract: { id: '1' } },
	},
	'insuranceContract/uploadDocument': {
		request: 'POST insurance_contracts/test-insuranceContractId/attachments',
		response: { id: '1' },
	},
	'insuranceContract/deleteDocument': {
		request: 'DELETE insurance_contracts/test-insuranceContractId/attachments/test-documentId',
		response: '',
		output: {
			deleted: true,
			id: 'test-documentId',
			insurance_contract_id: 'test-insuranceContractId',
		},
	},
	'recurringInvoice/getAll': {
		parameters: { filters: { statuses: ['active', 'suspended'], nextAfter: '2026-12-31T23:30:00Z' } },
		request: 'GET recurring_invoices',
		query: {
			...page,
			filter: { status: 'active,suspended', next_invoice_date_from: '2027-01-01' },
		},
		response: list('recurring_invoices'),
	},
	'recurringInvoice/get': {
		request: 'GET recurring_invoices/test-recurringInvoiceId',
		response: { recurring_invoice: { id: '1' } },
	},
	'recurringInvoice/create': {
		parameters: { ...documentItems, startDate: '2027-02-01', iban: 'DE89 3704' },
		request: 'POST recurring_invoices',
		body: {
			client_id: 'test-clientId',
			start_date: '2027-02-01',
			frequency: { value: 1, recurrence: 'monthly' },
			payment_terms_days: 14,
			invoice_status: 'draft',
			currency: 'EUR',
			bank_account: { iban: 'DE893704' },
			items: [documentItem],
		},
		response: { recurring_invoice: { id: '1' } },
	},
	'recurringInvoice/validate': {
		parameters: {
			...documentItems,
			startDate: '2027-02-01',
			iban: 'DE89',
			invoiceStatus: 'unpaid',
			sendTo: 'a@b.test, c@d.test',
			additionalFields: { mandateId: 'm-1', purchaseOrder: 'PO' },
		},
		request: 'POST recurring_invoices/validate',
		body: {
			client_id: 'test-clientId',
			start_date: '2027-02-01',
			frequency: { value: 1, recurrence: 'monthly' },
			payment_terms_days: 14,
			invoice_status: 'unpaid',
			currency: 'EUR',
			bank_account: { iban: 'DE89' },
			items: [documentItem],
			email_template: {
				send_to: ['a@b.test', 'c@d.test'],
				copy_to_self: true,
				email_title: 'test-emailTitle',
			},
			payment_methods: { direct_debit: { mandate_id: 'm-1' } },
			purchase_order: 'PO',
		},
		response: '',
		output: { valid: true },
	},
	'recurringInvoice/suspend': {
		request: 'POST recurring_invoices/test-recurringInvoiceId/suspend',
		response: { recurring_invoice: { id: '1' } },
	},
	'recurringInvoice/reactivate': {
		request: 'POST recurring_invoices/test-recurringInvoiceId/reactivate',
		response: { recurring_invoice: { id: '1' } },
	},
	'recurringInvoice/cancel': {
		request: 'POST recurring_invoices/test-recurringInvoiceId/cancel',
		response: { recurring_invoice: { id: '1' } },
	},
	'internationalTransfer/getAll': {
		parameters: { filters: { bankAccountId: 'a-1', statuses: ['settled'], updatedAfter: '2027-01-01T00:00:00Z' } },
		request: 'GET international/transfers',
		query: { ...page, bank_account_id: 'a-1', status: ['settled'], updated_at_from: '2027-01-01T00:00:00.000Z' },
		response: list('transfers'),
	},
	'internationalTransfer/get': {
		request: 'GET international/transfers/test-internationalTransferId',
		response: { transfer: { id: '1' } },
	},
	'internationalTransfer/createQuote': {
		parameters: { currency: 'usd', amount: '110.00' },
		request: 'POST international/quotes',
		body: { source_currency: 'EUR', target_currency: 'USD', target_amount: '110.00' },
		response: { quote: { id: '1' } },
	},
	'internationalTransfer/getRequirements': {
		parameters: { details: '{"reference": "A"}' },
		request: 'POST international/transfers/requirements',
		body: { quote_id: 'test-quoteId', target_account_id: 'test-targetAccountId', details: { reference: 'A' } },
		response: { requirements: [] },
		output: { requirements: [] },
	},
	'internationalTransfer/getCurrencies': {
		request: 'GET international/currencies',
		query: { source: 'EUR' },
		response: { currencies: [{ id: '1' }] },
	},
	'internationalTransfer/checkEligibility': {
		request: 'GET international/eligibility',
		response: { status: 'STATUS_ELIGIBLE' },
		output: { status: 'STATUS_ELIGIBLE' },
	},
	'internationalBeneficiary/getAll': {
		parameters: { currency: 'USD' },
		request: 'GET international/beneficiaries',
		query: { ...page, currency: 'USD' },
		response: list('beneficiaries'),
	},
	'internationalBeneficiary/create': {
		parameters: { currency: 'USD', accountType: 'aba', details: '{"accountNumber": "1"}' },
		request: 'POST international/beneficiaries',
		body: {
			quote_id: 'test-quoteId',
			payload: {
				currency: 'USD',
				type: 'aba',
				details: { accountNumber: '1' },
				legal_type: 'LEGAL_TYPE_COMPANY',
				owned_by_customer: false,
			},
		},
		response: { beneficiary: { id: '1' }, quote: { id: 'q' }, target_account_id: 123456 },
		output: { id: '1', target_account_id: '123456', quote: { id: 'q' } },
	},
	'internationalBeneficiary/update': {
		parameters: { currency: 'USD', details: '' },
		request: 'PUT international/beneficiaries/test-internationalBeneficiaryId',
		body: { quote_id: 'test-quoteId', payload: { currency: 'USD', type: 'swift_code', details: {} } },
		response: { beneficiary: { id: '1' }, target_account_id: 123456 },
		output: { id: '1', target_account_id: '123456' },
	},
	'internationalBeneficiary/delete': {
		request: 'DELETE international/beneficiaries/test-internationalBeneficiaryId',
		response: '',
		output: { deleted: true, id: 'test-internationalBeneficiaryId' },
	},
	'internationalBeneficiary/getRequirements': {
		parameters: { currency: 'USD', additionalFields: { accountType: 'aba', internationalBeneficiaryId: 'b-1' } },
		request: 'POST international/beneficiaries/requirements',
		body: {
			quote_id: 'test-quoteId',
			beneficiary_id: 'b-1',
			payload: { currency: 'USD', legal_type: 'LEGAL_TYPE_COMPANY', details: {}, type: 'aba' },
		},
		response: { requirements: [] },
		output: { requirements: [] },
	},
	'directDebit/getAll': {
		parameters: { filters: { statuses: ['scheduled'] } },
		request: 'GET sepa/direct_debit_subscriptions',
		query: { ...page, status: ['scheduled'] },
		response: list('direct_debit_subscriptions'),
	},
	'directDebit/get': {
		request: 'GET sepa/direct_debit_subscriptions/test-directDebitId',
		response: { direct_debit_subscription: { id: '1' } },
	},
	'directDebit/create': {
		parameters: { amount: '49.90', firstDate: '2027-02-01', frequency: 'custom', count: 12 },
		request: 'POST sepa/direct_debit_subscriptions',
		body: {
			direct_debit_subscription: {
				client_id: 'test-clientId',
				direct_debit_mandate_id: 'test-mandateId',
				bank_account_id: 'test-bankAccountId',
				initial_collection_date: '2027-02-01',
				amount: { value: '49.90', currency: 'EUR' },
				reference: 'test-reference',
				notify_client: true,
				schedule_type: 'custom',
				schedule_custom_interval: 2,
				schedule_custom_unit: 'weeks',
				schedule_total_collection_count: 12,
			},
		},
		response: { direct_debit_subscription: { id: '1' } },
	},
	'directDebit/cancel': {
		request: 'POST sepa/direct_debit_subscriptions/test-directDebitId/cancel',
		response: { direct_debit_subscription: { id: '1' } },
	},
	'directDebitCollection/getAll': {
		parameters: { filters: { directDebitId: 'd-1' } },
		request: 'GET sepa/direct_debit_collections',
		query: { ...page, direct_debit_subscription_id: 'd-1', sort_by: 'collection_date:desc' },
		response: list('direct_debit_collections'),
	},
	'directDebitCollection/get': {
		request: 'GET sepa/direct_debit_collections/test-collectionId',
		response: { direct_debit_collection: { id: '1' } },
	},
	'directDebitMandate/getAll': {
		parameters: { filters: { clientId: 'c-1' } },
		request: 'GET sepa/direct_debit_mandates',
		query: { ...page, client_id: 'c-1' },
		response: list('direct_debit_mandates'),
	},
	'directDebitMandate/get': {
		request: 'GET sepa/direct_debit_mandates/test-mandateId',
		response: { direct_debit_mandate: { id: '1' } },
	},
	'directDebitMandate/create': {
		request: 'POST sepa/direct_debit_mandates',
		body: { direct_debit_mandate: { client_id: 'test-clientId', send_mandate_signature_email: false } },
		response: { direct_debit_mandate: { id: '1' } },
	},
	'directDebitMandate/cancel': {
		request: 'POST sepa/direct_debit_mandates/test-mandateId/cancel',
		response: {},
		output: { success: true, id: 'test-mandateId' },
	},
};

/** Operations with several requests, which have their own test files. */
const TESTED_ELSEWHERE = [
	'bulkTransfer/create',
	'card/create',
	'card/createMany',
	'card/updateOptions',
	'client/update',
	'internationalTransfer/create',
	'paymentLink/createForInvoice',
	'recurringInvoice/update',
	'recurringTransfer/create',
	'reminder/create',
	'reminder/update',
	'request/createMultiTransfer',
	'supplier/update',
	'transfer/create',
];

test('every operation in the editor is covered by this file', () => {
	const offered = listOperations().map(({ resource, operation }) => `${resource}/${operation}`);
	assert.deepEqual(offered.sort(), [...Object.keys(OPERATIONS), ...TESTED_ELSEWHERE].sort());
});

const CASES = [3, 3.1].flatMap((version) => Object.entries(OPERATIONS).map((entry) => [version, ...entry]));

for (const [version, name, expected] of CASES) {
	test(`${name} sends the documented request and returns the data in version ${version}`, async () => {
		const [resource, operation] = name.split('/');
		const { requests, output } = await runNode(
			{
				authentication: needsOAuth2(resource, operation) ? 'oAuth2' : 'logKey',
				resource,
				operation,
				// This check has its own tests and sends more requests
				duplicateCheck: 'off',
				...expected.parameters,
			},
			{ version, respond: () => expected.response },
		);

		assert.equal(requests.length, 1);
		const [{ method, path, qs, body }] = requests;
		assert.equal(`${method} ${path}`, expected.request);
		assert.deepEqual(qs, expected.query ?? {});
		if (expected.body) assert.deepEqual(body, expected.body);
		assert.deepEqual(
			output.map(({ json, pairedItem }) => ({ json, pairedItem })),
			[{ json: expected.output ?? { id: '1' }, pairedItem: { item: 0 } }],
		);
	});
}
