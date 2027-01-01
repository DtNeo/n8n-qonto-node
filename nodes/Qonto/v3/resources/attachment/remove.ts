import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { attachmentIdField, transactionIdField } from './fields';

export const remove: Operation = {
	name: 'Remove From Transaction',
	value: 'remove',
	action: 'Remove an attachment from a transaction',
	description: 'Remove one attachment from a transaction',
	fields: [transactionIdField, attachmentIdField],
	async execute(itemIndex) {
		const transactionId = this.getNodeParameter('transactionId', itemIndex) as string;
		const attachmentId = this.getNodeParameter('attachmentId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `transactions/${encodePathSegment(transactionId)}/attachments/${encodePathSegment(attachmentId)}`,
			itemIndex,
		});
		return { success: true, transaction_id: transactionId, attachment_id: attachmentId };
	},
};
