import { INodeProperties } from 'n8n-workflow';

import { globalDiscountField, otherFieldsField } from '../../documents';
import { idField } from '../../fields';

export const quoteIdField = idField('Quote ID', 'quoteId', 'The UUID of the quote');

/** Editor names of the optional fields and their names in the Qonto API. */
export const TEXTS = { footer: 'footer', header: 'header', number: 'number', uploadId: 'upload_id' };

export const optionalFields: INodeProperties[] = [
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
		displayName: 'Uploaded File ID',
		name: 'uploadId',
		type: 'string',
		default: '',
		description: 'The ID from "Client Invoice > Upload File", to add a PDF to the quote',
	},
];
