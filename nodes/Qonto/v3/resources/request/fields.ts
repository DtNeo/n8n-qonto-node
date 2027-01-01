import { INodeProperties } from 'n8n-workflow';

import { idField } from '../../fields';

/** What to approve or decline. Qonto does not allow this for expense reports. */
export const requestFields: INodeProperties[] = [
	{
		displayName: 'Request Type',
		name: 'requestType',
		type: 'options',
		options: [
			{ name: 'Flash Card', value: 'flash_cards' },
			{ name: 'Multi Transfer', value: 'multi_transfers' },
			{ name: 'Transfer', value: 'transfers' },
			{ name: 'Virtual Card', value: 'virtual_cards' },
		],
		default: 'transfers',
	},
	idField('Request ID', 'requestId', 'The UUID of the request'),
];
