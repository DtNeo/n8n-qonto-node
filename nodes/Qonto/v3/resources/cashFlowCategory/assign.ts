import { qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { readIds } from '../../payments';
import { Operation } from '../../types';
import { categoryField, transactionIdsField } from './fields';

export const assign: Operation = {
	name: 'Assign to Transactions',
	value: 'assign',
	action: 'Assign a cash flow category to transactions',
	description: 'Set the category of transactions and replace the previous one',
	fields: [
		transactionIdsField,
		{
			...categoryField,
			description:
				'If a category has subcategories, Qonto only accepts one of these. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		},
	],
	async execute(itemIndex) {
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cash_flow_categories/assignments',
			body: {
				transaction_ids: readIds.call(this, 'transactionIds', itemIndex, 100),
				category_id: readText(this, 'categoryId', itemIndex),
			},
			itemIndex,
		});
	},
};

export const unassign: Operation = {
	name: 'Remove From Transactions',
	value: 'unassign',
	action: 'Remove the cash flow category from transactions',
	description: 'Clear the category of transactions',
	fields: [transactionIdsField],
	async execute(itemIndex) {
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cash_flow_categories/unassignments',
			body: { transaction_ids: readIds.call(this, 'transactionIds', itemIndex, 100) },
			itemIndex,
		});
	},
};
