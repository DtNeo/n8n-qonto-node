import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { transactionIdField } from './fields';

export const removeAll: Operation = {
	name: 'Remove All From Transaction',
	value: 'removeAll',
	action: 'Remove all attachments from a transaction',
	description: 'Remove every attachment from a transaction',
	fields: [transactionIdField],
	async execute(itemIndex) {
		const transactionId = this.getNodeParameter('transactionId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `transactions/${encodePathSegment(transactionId)}/attachments`,
			itemIndex,
		});
		return { success: true, transaction_id: transactionId };
	},
};
