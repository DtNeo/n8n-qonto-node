import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { getItems } from '../../documents';
import { idField } from '../../fields';

export const recurringInvoiceIdField = idField(
	'Recurring Invoice ID',
	'recurringInvoiceId',
	'The UUID of the recurring invoice',
);

export const invoiceStatusField: INodeProperties = {
	displayName: 'Create Invoices As',
	name: 'invoiceStatus',
	type: 'options',
	options: [
		{ name: 'Drafts', value: 'draft', description: 'You check and send each invoice yourself' },
		{
			name: 'Final Invoices',
			value: 'unpaid',
			description: 'Qonto sends each invoice to the client by email without asking you',
		},
	],
	default: 'draft',
};

export const termsField: INodeProperties = {
	displayName: 'Payment Terms (Days)',
	name: 'paymentTerms',
	type: 'number',
	typeOptions: { minValue: 0 },
	default: 14,
	description: 'Days between the date and the due date of each invoice',
};

export const ibanField: INodeProperties = {
	displayName: 'Payment IBAN',
	name: 'iban',
	type: 'string',
	default: '',
	description: 'Your account to which the client pays',
};

/** The email with which Qonto sends each final invoice. */
export const emailFields: INodeProperties[] = [
	{
		displayName: 'To Email',
		name: 'sendTo',
		type: 'string',
		default: '',
		placeholder: 'e.g. name@email.com',
		description: 'One or more recipients, separated by commas',
	},
	{ displayName: 'Subject', name: 'emailTitle', type: 'string', default: '' },
	{
		displayName: 'Message',
		name: 'emailBody',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
	},
	{
		displayName: 'Send Copy to Yourself',
		name: 'copyToSelf',
		type: 'boolean',
		default: true,
		description: 'Whether your organization also receives each invoice',
	},
];

export const referenceFields: INodeProperties[] = [
	{ displayName: 'Contract Reference', name: 'contractReference', type: 'string', default: '' },
	{ displayName: 'Project Reference', name: 'projectReference', type: 'string', default: '' },
	{ displayName: 'Purchase Order', name: 'purchaseOrder', type: 'string', default: '' },
];
export const REFERENCES = {
	contractReference: 'contract_reference',
	projectReference: 'project_reference',
	purchaseOrder: 'purchase_order',
};

export const mandateField: INodeProperties = {
	displayName: 'Direct Debit Mandate ID',
	name: 'mandateId',
	type: 'string',
	default: '',
	description:
		'Collect each final invoice from the account of the client with this SEPA mandate. Needs OAuth2 with the scope "sepa_direct_debit.write".',
};

/** Recurring invoices use another name for the exemption code than other documents. */
export const readItems = (context: IExecuteFunctions, itemIndex: number, currency: string): IDataObject[] =>
	getItems.call(context, itemIndex, currency, ({ vat_exemption_reason: code, ...item }) => ({
		...item,
		...(code ? { vat_exemption_code: code } : {}),
	}));
