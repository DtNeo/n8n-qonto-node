// A small imitation of the Qonto API for local development, without any dependency. It keeps its
// data in memory until it restarts. It is more tolerant than Qonto, so a workflow that runs here
// can still be refused by Qonto.
const { randomUUID } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const { createAttachment, createData, createTransaction } = require('./mock-data');

class MockError extends Error {
	constructor(status, code, detail) {
		super(detail);
		Object.assign(this, { status, code });
	}
}

/** Name of a single entry in the request and the response. */
const ENTRY_KEYS = {
	attachments: 'attachment',
	bank_accounts: 'bank_account',
	client_invoices: 'client_invoice',
	clients: 'client',
	credit_notes: 'credit_note',
	'international/beneficiaries': 'beneficiary',
	'international/transfers': 'transfer',
	internal_transfers: 'internal_transfer',
	labels: 'label',
	products: 'product',
	quotes: 'quote',
	'sepa/beneficiaries': 'beneficiary',
	'sepa/bulk_transfers': 'bulk_transfer',
	'sepa/direct_debit_collections': 'direct_debit_collection',
	'sepa/direct_debit_mandates': 'direct_debit_mandate',
	'sepa/direct_debit_subscriptions': 'direct_debit_subscription',
	'sepa/recurring_transfers': 'recurring_transfer',
	'sepa/transfers': 'transfer',
	statements: 'statement',
	supplier_invoices: 'supplier_invoice',
	suppliers: 'supplier',
	teams: 'team',
	transactions: 'transaction',
};

/** Lists that Qonto only returns as a whole. */
const READ_ONLY = [
	'cash_flow_categories',
	'cash_flow_scenarios',
	'memberships',
	'requests',
	'sepa/direct_debit_collections',
];

/** What an action below an entry changes, for example POST client_invoices/<id>/finalize. */
const ACTIONS = {
	'bank_accounts/close': { status: 'closed' },
	'client_invoices/finalize': { status: 'unpaid' },
	'client_invoices/mark_as_canceled': { status: 'canceled' },
	'client_invoices/mark_as_paid': { status: 'paid' },
	'client_invoices/send': {},
	'client_invoices/unmark_as_paid': { status: 'unpaid' },
	'credit_notes/send': {},
	'quotes/send': {},
	'sepa/direct_debit_mandates/cancel': { status: 'canceled', is_cancelable: false },
	'sepa/direct_debit_subscriptions/cancel': { status: 'canceled' },
	'sepa/recurring_transfers/cancel': { status: 'canceled', next_execution_date: null },
	'sepa/transfers/cancel': { status: 'canceled' },
	'supplier_invoices/mark_as_paid': { status: 'paid' },
	'supplier_invoices/reject': { status: 'rejected' },
	'supplier_invoices/unmark_as_paid': { status: 'to_pay' },
};

/** Actions for which Qonto returns no data. */
const SILENT_ACTIONS = ['send', 'cancel'];

/** Status of a new entry. */
const INITIAL_STATUS = {
	bank_accounts: 'active',
	client_invoices: 'draft',
	internal_transfers: 'pending',
	quotes: 'pending_approval',
	'sepa/beneficiaries': 'pending',
	'sepa/transfers': 'pending',
	supplier_invoices: 'to_review',
};

/**
 * Qonto stores "Rücklagen; März" as "Rucklagen Marz". That was seen in practice and is not
 * documented. What it makes of letters such as "ß" is a guess.
 */
const toStoredReference = (reference) =>
	String(reference ?? '')
		.replace(/ß/g, 'ss')
		.normalize('NFD')
		.replace(/[^A-Za-z0-9 /?:().,'+-]/g, '')
		.trim();

/** The smallest useful PDF with one line of text. */
function createPdf(text) {
	const content = `BT /F1 18 Tf 50 750 Td (${text.replace(/[^\w .-]/g, '')}) Tj ET`;
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
		`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
	];
	let pdf = '%PDF-1.4\n';
	const offsets = objects.map((object, index) => {
		const offset = pdf.length;
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
		return String(offset).padStart(10, '0');
	});
	const entries = offsets.map((offset) => `${offset} 00000 n \n`).join('');
	return Buffer.from(
		`${pdf}xref\n0 6\n0000000000 65535 f \n${entries}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`,
	);
}

/** Read a=1, b[]=2 and filter[c]=3 as { a: ['1'], b: ['2'], c: ['3'] }. */
function readQuery(searchParams) {
	const query = {};
	for (const [name, value] of searchParams) {
		const key = name.replace(/\[\d*\]$/, '').replace(/^filter\[(\w+)\]$/, '$1');
		(query[key] ??= []).push(...value.split(','));
	}
	return query;
}

/** Qonto compares the period of a statement, MM-YYYY, only if both limits are set. */
function matchesPeriod({ period }, { period_from: [from] = [], period_to: [to] = [] }) {
	for (const [name, value] of Object.entries({ period_from: from, period_to: to })) {
		if (value && !/^(0[1-9]|1[0-2])-\d{4}$/.test(value)) {
			throw new MockError(422, 'invalid_format', `${name} is in invalid format`);
		}
	}
	const toKey = (month) => month.split('-').reverse().join('-');
	return !from || !to || (toKey(period) >= toKey(from) && toKey(period) <= toKey(to));
}

/** Apply each criterion whose name is a field of the entry. Others have no effect. */
function matches(entry, query) {
	return Object.entries(query).every(([name, values]) => {
		const [, field, bound] = /^(\w+)_(from|to)$/.exec(name) ?? [];
		if (field === 'period' && field in entry) return matchesPeriod(entry, query);
		if (field && field in entry) {
			if (!entry[field]) return false;
			const difference = Date.parse(entry[field]) - Date.parse(values[0]);
			return bound === 'from' ? difference >= 0 : difference <= 0;
		}
		if (name === 'with_attachments' && entry.attachment_ids) {
			return entry.attachment_ids.length > 0 === (values[0] === 'true');
		}
		if (name === 'exclude_credit_notes' && values[0] === 'true') return !entry.is_credit_note;
		if (name === 'due_date') {
			if (!entry.due_date) return values[0] === 'missing_date';
			return values[0] === (Date.parse(entry.due_date) > Date.now() ? 'future' : 'past_and_today');
		}
		if (name === 'name') return String(entry.name).toLowerCase().includes(values[0].toLowerCase());
		return !(name in entry) || values.includes(String(entry[name]));
	});
}

function sortEntries(entries, sortBy) {
	const [field, direction] = (sortBy ?? '').split(':');
	// The period of a statement is MM-YYYY
	const toKey = (entry) => String(entry[field] ?? '').replace(/^(\d\d)-(\d{4})$/, '$2-$1');
	if (!entries.some((entry) => field in entry)) return entries;
	const sign = direction === 'desc' ? -1 : 1;
	return [...entries].sort((a, b) => sign * toKey(a).localeCompare(toKey(b)));
}

function toPage(key, entries, { page = [1], per_page: perPage = [100], sort_by: sortBy = [] }) {
	const sorted = sortEntries(entries, sortBy[0]);
	const [current, size] = [Number(page[0]), Math.min(Number(perPage[0]), 100)];
	const totalPages = Math.ceil(sorted.length / size);
	return {
		[key]: sorted.slice((current - 1) * size, current * size),
		meta: {
			current_page: current,
			next_page: current < totalPages ? current + 1 : null,
			prev_page: current > 1 ? current - 1 : null,
			total_pages: totalPages,
			total_count: sorted.length,
			per_page: size,
		},
	};
}

/** Create a mock with its own data. `handle` answers one request. */
function createMock() {
	const data = createData();
	const answers = new Map();

	const find = (collection, id) => {
		const entry = data[collection].find((candidate) => candidate.id === id);
		if (!entry) throw new MockError(404, 'not_found', `There is no ${collection} entry with the ID ${id}`);
		return entry;
	};
	const remove = (collection, id) => data[collection].splice(data[collection].indexOf(find(collection, id)), 1);
	const update = (entry, changes) => Object.assign(entry, changes, { updated_at: new Date().toISOString() });
	const addFile = ({ fileName = 'upload.pdf' }) => {
		const attachment = createAttachment(randomUUID(), fileName);
		data.attachments.push(attachment);
		return attachment;
	};

	const addDetails = (transaction, includes = []) => ({
		...transaction,
		...(includes.includes('attachments') && {
			attachments: data.attachments.filter(({ id }) => transaction.attachment_ids.includes(id)),
		}),
		...(includes.includes('labels') && {
			labels: data.labels.filter(({ id }) => transaction.label_ids.includes(id)),
		}),
		...(includes.includes('vat_details') && { vat_details: { items: [] } }),
	});

	function create(collection, body) {
		const now = new Date().toISOString();
		const entry = { ...(body[ENTRY_KEYS[collection]] ?? body), id: randomUUID() };
		if (entry.reference) entry.reference = toStoredReference(entry.reference);
		const created =
			collection === 'transactions'
				? createTransaction(entry)
				: { status: INITIAL_STATUS[collection], created_at: now, updated_at: now, ...entry };
		data[collection].unshift(created);
		return created;
	}

	/** What Qonto adds to a new transfer. It also keeps an unknown payee as a beneficiary. */
	function createTransfer(collection, { beneficiary, ...fields }, bankAccountId) {
		const { id: beneficiaryId = fields.beneficiary_id } = beneficiary
			? (data['sepa/beneficiaries'].find(({ iban }) => iban === beneficiary.iban) ??
				create('sepa/beneficiaries', { trusted: false, ...beneficiary }))
			: {};
		return create(collection, {
			bank_account_id: bankAccountId,
			...fields,
			beneficiary_id: beneficiaryId,
			amount_cents: Math.round(Number(fields.amount) * 100),
			amount_currency: 'EUR',
			...(collection === 'sepa/transfers' && {
				scheduled_date: fields.scheduled_date ?? new Date().toISOString().slice(0, 10),
			}),
		});
	}

	function createBulkTransfer({ bank_account_id: bankAccountId, bulk_transfers: transfers }) {
		const results = transfers.map(({ client_transfer_id: clientId, ...fields }) => ({
			client_transfer_id: clientId,
			status: 'completed',
			transfer_id: createTransfer('sepa/transfers', fields, bankAccountId).id,
			errors: null,
		}));
		const total = results.length;
		return create('sepa/bulk_transfers', {
			total_count: total,
			completed_count: total,
			failed_count: 0,
			pending_count: 0,
			results,
		});
	}

	function createInternalTransfer(fields) {
		const account = data.bank_accounts.find(({ iban }) => iban === fields.debit_iban);
		create('transactions', {
			bank_account_id: account?.id,
			label: 'Internal transfer',
			side: 'debit',
			operation_type: 'transfer',
			amount: fields.amount,
			reference: fields.reference,
			transfer: { counterparty_account_number: fields.credit_iban },
		});
		return create('internal_transfers', { ...fields, amount_cents: Math.round(Number(fields.amount) * 100) });
	}

	function createMandate(fields) {
		const mandate = create('sepa/direct_debit_mandates', {
			unique_mandate_reference: `UMR-${data['sepa/direct_debit_mandates'].length + 1}`,
			status: 'pending_signature',
			is_cancelable: true,
			...fields,
		});
		return update(mandate, { sign_url: `https://pay.qonto.com/mandates/${mandate.id}` });
	}

	/** A direct debit with a signed mandate gets its first collection at once. */
	function createDirectDebit({ client_id: clientId, send_mandate_signature_email: _, ...fields }) {
		const mandate = fields.direct_debit_mandate_id
			? find('sepa/direct_debit_mandates', fields.direct_debit_mandate_id)
			: createMandate({ client_id: clientId });
		const isSigned = mandate.status === 'approved';
		const directDebit = create('sepa/direct_debit_subscriptions', {
			...fields,
			direct_debit_mandate_id: mandate.id,
			status: isSigned ? 'scheduled' : 'pending_mandate_signature',
			schedule_next_collection_date: fields.initial_collection_date,
			...(!isSigned && { sign_url: mandate.sign_url }),
		});
		if (isSigned) {
			create('sepa/direct_debit_collections', {
				direct_debit_subscription_id: directDebit.id,
				amount: fields.amount,
				collection_date: fields.initial_collection_date,
				reference: fields.reference,
				status: 'pending',
				unique_mandate_reference: mandate.unique_mandate_reference,
			});
		}
		return directDebit;
	}

	/** An invented exchange rate and fee. */
	function createQuote({ source_currency: from, target_currency: to, source_amount: source, target_amount: target }) {
		const rate = from === to ? 1 : 1.1;
		const format = (value, currency) => ({ value: Number(value).toFixed(2), currency });
		return {
			id: randomUUID(),
			status: 'PENDING',
			created_at: new Date().toISOString(),
			expired_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
			source_amount: format(source ?? target / rate, from),
			target_amount: format(target ?? source * rate, to),
			rate,
			fees: { total_amount: format(5, from) },
		};
	}

	const toRequirements = (type, key, name) => ({
		requirements: [
			{
				type,
				fields: [
					{ name, group: [{ key, name, type: 'text', required: true, refresh_requirements_on_change: false }] },
				],
			},
		],
	});

	function createInternationalBeneficiary({ payload }) {
		const { details = {}, ...fields } = payload;
		const beneficiary = create('international/beneficiaries', {
			name: details.accountHolderName ?? 'New beneficiary',
			country: details.address?.country ?? 'US',
			currency: fields.currency,
			payment_type: fields.type,
			account_identifier: String(details.accountNumber ?? '123456789'),
			legal_type: fields.legal_type,
			owned_by_customer: fields.owned_by_customer,
		});
		return { beneficiary, target_account_id: 123456 };
	}

	function createInternationalTransfer({ details, source_amount: source, ...fields }) {
		const transfer = create('international/transfers', {
			...fields,
			source_amount: source,
			amount: Number(source.value),
			amount_currency: source.currency,
			reference: details.reference,
			status: 'processing',
		});
		// Qonto uses another name for the status in the first answer
		return { transfer: { ...transfer, status: 'TRANSACTION_STATUS_PROCESSING' } };
	}

	/** Requests that do not follow the common pattern. */
	const special = {
		'GET organization': () => ({ organization: data.organization }),
		'GET membership': () => ({ membership: data.memberships[0] }),
		'GET transactions': ({ query: { includes, iban, ...query } }) => {
			if (iban) query.bank_account_id = [data.bank_accounts.find((account) => account.iban === iban[0])?.id];
			const found = data.transactions.filter((entry) => matches(entry, query));
			const page = toPage('transactions', found, query);
			return { ...page, transactions: page.transactions.map((entry) => addDetails(entry, includes)) };
		},
		'GET transactions/:id': ({ id, query }) => ({
			transaction: addDetails(find('transactions', id), query.includes),
		}),
		'GET transactions/:id/attachments': ({ id, query }) =>
			toPage('attachments', addDetails(find('transactions', id), ['attachments']).attachments, query),
		'POST transactions/:id/attachments': ({ id, body }) => {
			const transaction = find('transactions', id);
			update(transaction, { attachment_ids: [...transaction.attachment_ids, addFile(body).id] });
		},
		'DELETE transactions/:id/attachments': ({ id }) => {
			update(find('transactions', id), { attachment_ids: [] });
		},
		'DELETE transactions/:id/attachments/:child': ({ id, child }) => {
			const transaction = find('transactions', id);
			update(transaction, { attachment_ids: transaction.attachment_ids.filter((entry) => entry !== child) });
		},
		'POST attachments': ({ body }) => ({ attachment: addFile(body) }),
		'GET bank_accounts/:id/iban_certificate': ({ id }) => createPdf(`IBAN certificate ${find('bank_accounts', id).iban}`),
		'GET credit_notes/:id/file': ({ id }) => createPdf(`Credit note ${find('credit_notes', id).number}`),
		'POST suppliers/search': ({ body }) =>
			toPage('suppliers', data.suppliers, {
				page: [body.pagination?.page ?? 1],
				per_page: [body.pagination?.per_page ?? 100],
			}),
		'GET suppliers/:id': ({ id }) => find('suppliers', id),
		'POST supplier_invoices/bulk': ({ body }) => ({
			supplier_invoices: [
				create('supplier_invoices', { is_credit_note: false, attachment_id: addFile(body).id }),
			],
			errors: [],
		}),
		'POST sepa/direct_debit_mandates': ({ body }) => ({
			direct_debit_mandate: createMandate(body.direct_debit_mandate),
		}),
		'POST sepa/direct_debit_subscriptions': ({ body }) => ({
			direct_debit_subscription: createDirectDebit(body.direct_debit_subscription),
		}),
		'GET international/eligibility': () => ({ status: 'STATUS_ELIGIBLE' }),
		'GET international/currencies': () => ({
			currencies: ['US', 'GB', 'CH'].map((country, index) => ({
				currency_code: ['USD', 'GBP', 'CHF'][index],
				country_code: country,
			})),
		}),
		'POST international/quotes': ({ body }) => ({ quote: createQuote(body) }),
		'POST international/beneficiaries/requirements': () => toRequirements('aba', 'accountNumber', 'Account number'),
		'POST international/transfers/requirements': () => toRequirements('transfer', 'reference', 'Reference'),
		'POST international/beneficiaries': ({ body }) => createInternationalBeneficiary(body),
		'PUT international/beneficiaries/:id': ({ id }) => ({
			beneficiary: find('international/beneficiaries', id),
			target_account_id: 123456,
		}),
		'POST international/transfers': ({ body }) => createInternationalTransfer(body),
		'POST internal_transfers': ({ body }) => ({
			internal_transfer: createInternalTransfer(body.internal_transfer),
		}),
		'POST sepa/transfers': ({ body }) => ({ transfer: createTransfer('sepa/transfers', body.transfer) }),
		'POST sepa/recurring_transfers': ({ body: { recurring_transfer: fields } }) => ({
			recurring_transfer: createTransfer('sepa/recurring_transfers', {
				next_execution_date: fields.first_execution_date,
				...fields,
			}),
		}),
		'POST sepa/bulk_transfers': ({ body }) => ({ bulk_transfer: createBulkTransfer(body) }),
		'POST sepa/bulk_verify_payee': ({ body }) => ({
			requests: body.requests.map(({ id }) => ({ id, response: { match_result: 'MATCH_RESULT_MATCH' } })),
			proof_token: { token: randomUUID() },
		}),
		'POST sepa/verify_payee': () => ({
			match_result: 'MATCH_RESULT_MATCH',
			proof_token: { token: randomUUID() },
		}),
		'POST sepa/transfers/:id/download_proof': ({ id }) => createPdf(`Transfer ${find('sepa/transfers', id).reference}`),
	};
	for (const trusted of [true, false]) {
		special[`PATCH sepa/beneficiaries/${trusted ? 'trust' : 'untrust'}`] = ({ body }) => ({
			beneficiaries: body.ids.map((id) => update(find('sepa/beneficiaries', id), { trusted })),
		});
	}

	function decideRequest({ type, id, decision, body }) {
		const request = find('requests', id);
		if (`${request.request_type}s` !== type) throw new MockError(404, 'not_found', `Request ${id} has another type`);
		if (request.status !== 'pending') throw new MockError(422, 'invalid', `Request ${id} is ${request.status}`);
		return {
			[`request_${request.request_type}`]: update(request, {
				...body,
				status: decision === 'approve' ? 'approved' : 'declined',
				processed_at: new Date().toISOString(),
			}),
		};
	}

	function answer({ method, path, query, body }) {
		const segments = path.split('/').map(decodeURIComponent);
		const collection = ['sepa', 'international'].includes(segments[0]) ? segments.splice(0, 2).join('/') : segments.shift();
		const [id, action, child] = segments;

		const pattern = [collection, id && ':id', action, child && ':child'].filter(Boolean).join('/');
		const handler = special[`${method} ${path}`] ?? special[`${method} ${pattern}`];
		if (handler) return handler({ id, child, query, body });
		if (collection === 'requests' && method === 'POST' && ['approve', 'decline'].includes(child)) {
			return decideRequest({ type: id, id: action, decision: child, body });
		}

		const listKey = collection.split('/').pop();
		if (method === 'GET' && !id && collection in data) {
			return toPage(listKey, data[collection].filter((entry) => matches(entry, query)), query);
		}

		const key = ENTRY_KEYS[collection];
		if (key && !READ_ONLY.includes(collection)) {
			if (method === 'POST' && !id) return { [key]: create(collection, body) };
			if (id && !action) {
				if (method === 'GET') return { [key]: find(collection, id) };
				if (method === 'PATCH') return { [key]: update(find(collection, id), body[key] ?? body) };
				if (method === 'DELETE') return void remove(collection, id);
			}
			const changes = ACTIONS[`${collection}/${action}`];
			if (method === 'POST' && changes && !child) {
				const entry = update(find(collection, id), changes);
				if (SILENT_ACTIONS.includes(action) && collection !== 'sepa/direct_debit_subscriptions') return undefined;
				// Qonto returns supplier invoices without a surrounding key here
				return collection === 'supplier_invoices' ? entry : { [key]: entry };
			}
		}
		throw new MockError(501, 'not_in_mock', `The mock does not support ${method} ${path}`);
	}

	return {
		handle({ method, path, query = {}, body = {}, headers = {} }) {
			if (!headers.authorization) throw new MockError(401, 'unauthorized', 'The Authorization header is missing');
			const idempotencyKey = headers['x-qonto-idempotency-key'];
			const key = idempotencyKey && `${method} ${path} ${idempotencyKey}`;
			// A repeated key returns the first answer instead of carrying out the request again
			if (key && answers.has(key)) return answers.get(key);
			const result = answer({ method, path, query, body });
			if (key) answers.set(key, result);
			return result;
		},
	};
}

async function readBody(request) {
	const chunks = [];
	for await (const chunk of request) chunks.push(chunk);
	const content = Buffer.concat(chunks);
	if (content.length === 0) return {};
	if (request.headers['content-type']?.startsWith('multipart/form-data')) {
		// The content is not kept. A download returns an example file.
		return { fileName: /filename="([^"]+)"/.exec(content.toString())?.[1] };
	}
	try {
		return JSON.parse(content.toString());
	} catch {
		throw new MockError(400, 'bad_request', 'The body is not valid JSON');
	}
}

function createListener(log = () => {}) {
	const mock = createMock();
	return async (request, response) => {
		const { pathname, searchParams } = new URL(request.url, 'http://mock');
		const send = (status, content = '') => {
			const isFile = Buffer.isBuffer(content);
			if (pathname !== '/health') log(`${status} ${request.method} ${request.url}`);
			response.writeHead(status, { 'content-type': isFile ? 'application/pdf' : 'application/json' });
			response.end(isFile || content === '' ? content : JSON.stringify(content));
		};

		try {
			if (pathname === '/health') return send(200, { status: 'ok' });
			if (pathname.startsWith('/files/')) return send(200, createPdf(decodeURIComponent(pathname.slice(7))));
			if (!pathname.startsWith('/v2/')) throw new MockError(404, 'not_found', `There is nothing at ${pathname}`);
			const result = mock.handle({
				method: request.method,
				path: pathname.slice('/v2/'.length),
				query: readQuery(searchParams),
				body: await readBody(request),
				headers: request.headers,
			});
			send(result === undefined ? 204 : 200, result);
		} catch (error) {
			const { status = 500, code = 'mock_error', message } = error;
			if (status === 500) console.error(error);
			send(status, { errors: [{ code, detail: message }], trace_id: 'mock' });
		}
	};
}

if (require.main === module) {
	const listener = createListener(console.log);
	http.createServer(listener).listen(8080);
	if (existsSync('/certificate/cert.pem')) {
		const [cert, key] = ['cert', 'key'].map((name) => readFileSync(`/certificate/${name}.pem`));
		https.createServer({ cert, key }, listener).listen(443);
	}
	console.log('The mocked Qonto API is ready');
}

module.exports = { createListener };
