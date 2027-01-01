import { INodeProperties } from 'n8n-workflow';

export const includeField: INodeProperties = {
	displayName: 'Include',
	name: 'includes',
	type: 'multiOptions',
	options: [
		{ name: 'Attachments', value: 'attachments' },
		{ name: 'Labels', value: 'labels' },
		{ name: 'VAT Details', value: 'vat_details' },
	],
	default: [],
	description:
		'Details to add to each transaction. Attachments contain a download link that expires after 30 minutes.',
};
