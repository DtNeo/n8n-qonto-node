import { INodeProperties } from 'n8n-workflow';

import { choiceField } from '../../fields';

export const categoryField = choiceField('Category', 'categoryId', 'getCashFlowCategories', {
	required: true,
});

export const directionField: INodeProperties = {
	displayName: 'Direction',
	name: 'type',
	type: 'options',
	options: [
		{ name: 'Money Coming In', value: 'CATEGORY_TYPE_INFLOW' },
		{ name: 'Money Going Out', value: 'CATEGORY_TYPE_OUTFLOW' },
	],
	default: 'CATEGORY_TYPE_OUTFLOW',
};

export const transactionIdsField: INodeProperties = {
	displayName: 'Transaction IDs',
	name: 'transactionIds',
	type: 'string',
	required: true,
	default: '',
	description: 'Up to 100 UUIDs of transactions, separated by commas',
};
