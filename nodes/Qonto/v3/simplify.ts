import { IDataObject, INodeProperties } from 'n8n-workflow';

/**
 * The most important fields of each resource, with the names that Qonto uses. An expression that
 * works with the short output therefore also works with the complete one. Fields that Qonto does
 * not return stay out, for example the labels of a transaction that were not requested.
 */
const SUMMARIES: Record<string, string[]> = {
	bankAccount: ['id', 'name', 'status', 'iban', 'currency', 'balance', 'authorized_balance', 'main'],
	beneficiary: ['id', 'name', 'iban', 'email', 'status', 'trusted'],
	client: [
		'id',
		'name',
		'first_name',
		'last_name',
		'kind',
		'type',
		'email',
		'currency',
		'vat_number',
		'billing_address',
	],
	clientInvoice: [
		'id',
		'number',
		'status',
		'client.id',
		'client.name',
		'client.first_name',
		'client.last_name',
		'client.email',
		'total_amount',
		'amount_paid',
		'issue_date',
		'due_date',
		'paid_at',
		'invoice_url',
		'attachment_id',
	],
	creditNote: [
		'id',
		'number',
		'invoice_id',
		'client.id',
		'client.name',
		'client.first_name',
		'client.last_name',
		'total_amount',
		'issue_date',
		'credit_note_url',
		'attachment_id',
	],
	membership: ['id', 'first_name', 'last_name', 'email', 'role', 'status', 'team_id'],
	quote: [
		'id',
		'number',
		'status',
		'client.id',
		'client.name',
		'client.first_name',
		'client.last_name',
		'client.email',
		'total_amount',
		'issue_date',
		'expiry_date',
		'quote_url',
		'invoice_ids',
		'attachment_id',
	],
	recurringInvoice: [
		'id',
		'status',
		'client_id',
		'client_name',
		'frequency',
		'start_date',
		'end_date',
		'next_invoice_date',
		'invoice_status',
		'amount_due',
	],
	supplier: ['id', 'name', 'status', 'currency', 'payment_details', 'contact_info', 'tax_identifiers'],
	supplierInvoice: [
		'id',
		'invoice_number',
		'status',
		'supplier_id',
		'supplier_name',
		'description',
		'total_amount',
		'payable_amount',
		'iban',
		'issue_date',
		'due_date',
		'payment_date',
		'is_credit_note',
		'attachment_id',
		'file_name',
	],
	transaction: [
		'id',
		'status',
		'side',
		'operation_type',
		'amount',
		'currency',
		'label',
		'reference',
		'note',
		'emitted_at',
		'settled_at',
		'bank_account_id',
		'attachment_ids',
		'attachment_required',
		'attachments',
		'labels',
		'vat_details',
	],
	transfer: [
		'id',
		'status',
		'amount',
		'amount_currency',
		'beneficiary_id',
		'reference',
		'note',
		'scheduled_date',
		'completed_at',
		'declined_reason',
		'bank_account_id',
		'transaction_id',
	],
};

export const simplifyField: INodeProperties = {
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: false,
	description: 'Whether to return a simplified version of the response instead of the raw data',
};

export const canSimplify = (resource: string, operation: string): boolean =>
	resource in SUMMARIES && ['get', 'getAll'].includes(operation);

/** Keep only the most important fields. */
export function simplify(resource: string, entry: IDataObject): IDataObject {
	const summary: IDataObject = {};
	for (const path of SUMMARIES[resource]) {
		const [name, child] = path.split('.');
		const value = entry[name];
		if (value === undefined) continue;
		if (!child || value === null) {
			summary[name] = value;
			continue;
		}
		const group = ((summary[name] as IDataObject | undefined) ??= {}) as IDataObject;
		const childValue = (value as IDataObject)[child];
		if (childValue !== undefined) group[child] = childValue;
	}
	return summary;
}
