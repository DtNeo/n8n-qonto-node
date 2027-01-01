import { encodePathSegment, qontoRequestAll } from '../../../shared';
import { getLimit, idField, returnAllFields } from '../../fields';
import { Operation } from '../../types';

export const getLinked: Operation = {
	name: 'Get Linked',
	value: 'getLinked',
	action: 'Get linked transactions',
	description: 'Get the transactions that belong to another one, such as its fees',
	fields: [
		idField('Transaction ID', 'transactionId', 'The UUID of the parent transaction'),
		...returnAllFields,
		{
			displayName: 'Link Types',
			name: 'linkTypes',
			type: 'multiOptions',
			options: [
				{ name: 'Deferred Debit Card Repayment', value: 'ddc_repayment' },
				{ name: 'Merged Fee', value: 'merged_fee' },
				{ name: 'Related Fee', value: 'related_fee' },
			],
			default: [],
			description: 'All types are returned if none is selected',
		},
	],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transactionId', itemIndex) as string;
		return await qontoRequestAll.call(this, {
			endpoint: `transactions/${encodePathSegment(id)}/child_transaction_links`,
			key: 'links',
			query: { link_types: this.getNodeParameter('linkTypes', itemIndex) as string[] },
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
