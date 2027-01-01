import { encodePathSegment, qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { Operation } from '../../types';
import { includeField } from './includes';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a transaction',
	description: 'Get a transaction by its ID',
	fields: [idField('Transaction ID', 'transactionId', 'The UUID in the field "ID" of a transaction'), includeField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transactionId', itemIndex) as string;
		const { transaction } = await qontoRequest.call(this, {
			endpoint: `transactions/${encodePathSegment(id)}`,
			query: { includes: this.getNodeParameter('includes', itemIndex) as string[] },
			itemIndex,
		});
		return transaction;
	},
};
