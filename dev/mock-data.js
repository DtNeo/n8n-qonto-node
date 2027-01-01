// Invented data of the mocked Qonto API. All dates are relative to the start of the mock.
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const day = (days) => ago(days).slice(0, 10);
const month = (days) => `${day(days).slice(5, 7)}-${day(days).slice(0, 4)}`;

/** Readable and stable IDs in the form of a UUID. */
const id = (group, number) =>
	`${String(group).padStart(8, '0')}-0000-4000-8000-${String(number).padStart(12, '0')}`;

const euros = (value) => ({ value: value.toFixed(2), currency: 'EUR' });
const dates = (days) => ({ created_at: ago(days), updated_at: ago(days) });

// Example IBANs with valid check digits
const IBANS = ['DE89370400440532013000', 'FR1420041010050500013M02606', 'NL91ABNA0417164300'];

function createData() {
	const organizationId = id(1, 1);
	const bankAccounts = [
		['Main account', IBANS[0], 18250.4],
		['Taxes', IBANS[1], 6400],
	].map(([name, iban, balance], index) => ({
		id: id(2, index + 1),
		name,
		iban,
		bic: 'QNTODEB2XXX',
		currency: 'EUR',
		balance,
		balance_cents: Math.round(balance * 100),
		authorized_balance: balance,
		authorized_balance_cents: Math.round(balance * 100),
		status: 'active',
		main: index === 0,
		organization_id: organizationId,
		updated_at: ago(0),
	}));

	const labels = ['Office', 'Travel', 'Software'].map((name, index) => ({
		id: id(3, index + 1),
		name,
		parent_id: null,
	}));

	const attachments = ['receipt.pdf', 'supplier-invoice.pdf', 'client-invoice.pdf', 'quote.pdf', 'credit-note.pdf'].map(
		(name, index) => createAttachment(id(4, index + 1), name),
	);

	const partners = [
		['Muster GmbH', 'credit', 'income', 2380],
		['Train tickets', 'debit', 'card', 89.9],
		['Cloud hosting', 'debit', 'direct_debit', 49],
		['Office supplies', 'debit', 'transfer', 132.45],
		['Example Studio', 'credit', 'income', 950],
	];
	// More than one page of 100, so that reading all entries can be tested
	const transactions = Array.from({ length: 120 }, (_, index) => {
		const [label, side, operationType, amount] = partners[index % partners.length];
		return createTransaction({
			id: id(5, index + 1),
			bank_account_id: bankAccounts[index % 10 === 9 ? 1 : 0].id,
			label,
			side,
			operation_type: operationType,
			amount: amount + index,
			status: index === 1 ? 'pending' : 'completed',
			settled_at: index === 1 ? null : ago(index + 0.5),
			emitted_at: ago(index + 0.5),
			...dates(index + 0.5),
			attachment_ids: index === 3 ? [attachments[0].id] : [],
			label_ids: index % 5 === 1 ? [labels[1].id] : [],
		});
	});

	const team = { id: id(6, 1), name: 'Everyone' };
	const memberships = [
		['Alex', 'Example', 'owner'],
		['Kim', 'Sample', 'employee'],
	].map(([firstName, lastName, role], index) => ({
		id: id(7, index + 1),
		first_name: firstName,
		last_name: lastName,
		email: `${firstName.toLowerCase()}@example.com`,
		role,
		status: 'active',
		team_id: team.id,
	}));

	const clients = ['Muster GmbH', 'Example Studio'].map((name, index) => ({
		id: id(8, index + 1),
		name,
		type: 'company',
		email: `billing${index + 1}@example.com`,
		currency: 'EUR',
		locale: 'en',
		...dates(200 - index),
	}));
	const suppliers = ['Cloud hosting', 'Office supplies'].map((name, index) => ({
		id: id(9, index + 1),
		name,
		iban: IBANS[2],
		...dates(200 - index),
	}));

	const document = (group, index, days) => ({
		id: id(group, index + 1),
		currency: 'EUR',
		total_amount: euros(1190 * (index + 1)),
		total_amount_cents: 119000 * (index + 1),
		issue_date: day(days),
		client: clients[index % clients.length],
		...dates(days),
	});
	const clientInvoices = ['paid', 'unpaid', 'draft'].map((status, index) => ({
		...document(10, index, 60 - index * 20),
		number: status === 'draft' ? null : `INV-${index + 1}`,
		status,
		due_date: day(30 - index * 20),
		attachment_id: attachments[2].id,
	}));
	const supplierInvoices = ['to_review', 'to_pay', 'paid'].map((status, index) => ({
		id: id(11, index + 1),
		invoice_number: `S-${index + 1}`,
		supplier_id: suppliers[index % suppliers.length].id,
		supplier_name: suppliers[index % suppliers.length].name,
		status,
		is_credit_note: false,
		total_amount: euros(49 + index * 100),
		issue_date: day(10 + index * 10),
		due_date: day(index * 10 - 10),
		attachment_id: attachments[1].id,
		...dates(10 + index * 10),
	}));

	return {
		organization: {
			id: organizationId,
			name: 'Mock company',
			slug: 'mock-company-1234',
			legal_name: 'Mock company GmbH',
			locale: 'en',
			legal_country: 'DE',
			bank_accounts: bankAccounts,
		},
		bank_accounts: bankAccounts,
		transactions,
		attachments,
		labels,
		teams: [team],
		memberships,
		statements: [30, 60, 90].map((days, index) => ({
			id: id(12, index + 1),
			bank_account_id: bankAccounts[0].id,
			period: month(days),
			file: {
				file_name: `statement-${month(days)}.pdf`,
				file_content_type: 'application/pdf',
				file_size: '600',
				file_url: fileUrl(`statement-${month(days)}.pdf`),
			},
		})),
		requests: ['transfer', 'virtual_card'].map((type, index) => ({
			id: id(13, index + 1),
			request_type: type,
			status: 'pending',
			initiator_id: memberships[1].id,
			note: 'Example request',
			...(type === 'transfer' && { amount: '120.00', currency: 'EUR', credit_iban: IBANS[2] }),
			...dates(index + 1),
			processed_at: null,
		})),
		'sepa/beneficiaries': ['Office supplies', 'Example landlord'].map((name, index) => ({
			id: id(14, index + 1),
			name,
			iban: IBANS[2],
			bic: 'ABNANL2A',
			email: null,
			trusted: index === 0,
			status: 'validated',
			...dates(100 + index),
		})),
		'sepa/transfers': [
			{
				id: id(15, 1),
				bank_account_id: bankAccounts[0].id,
				beneficiary_id: id(14, 1),
				amount: 132.45,
				amount_cents: 13245,
				amount_currency: 'EUR',
				reference: 'Invoice S-2',
				status: 'pending',
				scheduled_date: day(-3),
				...dates(1),
			},
		],
		'international/beneficiaries': [
			{
				id: id(21, 1),
				name: 'Example Inc.',
				country: 'US',
				currency: 'USD',
				payment_type: 'aba',
				account_identifier: '123456789',
				legal_type: 'LEGAL_TYPE_COMPANY',
				owned_by_customer: false,
			},
		],
		'international/transfers': [],
		'sepa/bulk_transfers': [],
		'sepa/direct_debit_collections': [],
		'sepa/direct_debit_mandates': [
			{
				id: id(22, 1),
				unique_mandate_reference: 'UMR-1',
				client_id: clients[0].id,
				status: 'approved',
				is_cancelable: true,
				mandate_signature_date: ago(40),
				...dates(40),
			},
		],
		'sepa/direct_debit_subscriptions': [],
		'sepa/recurring_transfers': [],
		internal_transfers: [],
		clients,
		suppliers,
		products: [
			{ id: id(16, 1), title: 'Consulting', unit: 'hour', unit_price: euros(99.9), vat_rate: '0.19', ...dates(90) },
		],
		client_invoices: clientInvoices,
		supplier_invoices: supplierInvoices,
		quotes: [
			{ ...document(17, 0, 5), number: 'Q-1', status: 'pending_approval', attachment_id: attachments[3].id },
		],
		credit_notes: [
			{ ...document(18, 0, 15), number: 'CN-1', invoice_id: clientInvoices[0].id, attachment_id: attachments[4].id },
		],
		cash_flow_categories: [
			{ id: id(19, 1), name: 'Operations', subcategories: [{ id: id(19, 2), name: 'Hosting' }] },
			{ id: id(19, 3), name: 'Sales', subcategories: [] },
		],
		cash_flow_scenarios: [{ id: id(20, 1), name: 'Base plan' }],
	};
}

const fileUrl = (name) => `https://thirdparty-sandbox.staging.qonto.co/files/${encodeURIComponent(name)}`;

const createAttachment = (attachmentId, name) => ({
	id: attachmentId,
	created_at: new Date().toISOString(),
	file_name: name,
	file_size: '600',
	file_content_type: 'application/pdf',
	url: fileUrl(name),
});

/** Fill in what Qonto returns for every transaction. */
function createTransaction(fields) {
	const now = new Date().toISOString();
	const amount = Number(fields.amount ?? 10);
	return {
		bank_account_id: id(2, 1),
		label: 'New transaction',
		side: 'credit',
		operation_type: 'income',
		status: 'completed',
		currency: 'EUR',
		local_currency: 'EUR',
		note: null,
		reference: null,
		emitted_at: now,
		settled_at: now,
		created_at: now,
		updated_at: now,
		attachment_ids: [],
		label_ids: [],
		attachment_required: false,
		...fields,
		transaction_id: `mock-company-1234-${fields.id.slice(-6)}`,
		amount,
		amount_cents: Math.round(amount * 100),
		local_amount: amount,
		local_amount_cents: Math.round(amount * 100),
	};
}

module.exports = { createAttachment, createData, createTransaction };
