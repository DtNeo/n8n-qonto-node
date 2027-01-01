import { encodePathSegment, qontoRequestAll } from '../../../shared';
import { getLimit, returnAllFields } from '../../fields';
import { Operation } from '../../types';
import { transactionIdField } from './fields';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get the attachments of a transaction',
	description: 'Get the attachments of a transaction',
	fields: [transactionIdField, ...returnAllFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transactionId', itemIndex) as string;
		return await qontoRequestAll.call(this, {
			endpoint: `transactions/${encodePathSegment(id)}/attachments`,
			key: 'attachments',
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
