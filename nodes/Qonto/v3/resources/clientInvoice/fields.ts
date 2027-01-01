import { INodeProperties } from 'n8n-workflow';

import { globalDiscountField, otherFieldsField } from '../../documents';
import { idField } from '../../fields';

export const clientInvoiceIdField = idField(
	'Client Invoice ID',
	'clientInvoiceId',
	'The UUID of the client invoice',
);

/** Editor names of the optional fields and their names in the Qonto API. */
export const DATES = { performanceStart: 'performance_start_date', performanceEnd: 'performance_end_date' };
export const TEXTS = {
	contractReference: 'contract_reference',
	footer: 'footer',
	header: 'header',
	number: 'number',
	projectReference: 'project_reference',
	purchaseOrder: 'purchase_order',
	terms: 'terms_and_conditions',
	uploadId: 'upload_id',
};

export const optionalFields: INodeProperties[] = [
	{ displayName: 'Contract Reference', name: 'contractReference', type: 'string', default: '' },
	globalDiscountField,
	{ displayName: 'Footer', name: 'footer', type: 'string', default: '' },
	{ displayName: 'Header', name: 'header', type: 'string', default: '' },
	{
		displayName: 'Number',
		name: 'number',
		type: 'string',
		default: '',
		description: 'Only needed if automatic numbering is turned off in Qonto',
	},
	otherFieldsField,
	{
		displayName: 'Performance End',
		name: 'performanceEnd',
		type: 'dateTime',
		default: '',
		description: 'Last day on which the service was provided',
	},
	{
		displayName: 'Performance Start',
		name: 'performanceStart',
		type: 'dateTime',
		default: '',
		description: 'First day on which the service was provided',
	},
	{ displayName: 'Project Reference', name: 'projectReference', type: 'string', default: '' },
	{ displayName: 'Purchase Order', name: 'purchaseOrder', type: 'string', default: '' },
	{ displayName: 'Terms and Conditions', name: 'terms', type: 'string', typeOptions: { rows: 3 }, default: '' },
	{
		displayName: 'Uploaded File ID',
		name: 'uploadId',
		type: 'string',
		default: '',
		description: 'The ID from the operation "Upload File", to add a PDF to the invoice',
	},
];
