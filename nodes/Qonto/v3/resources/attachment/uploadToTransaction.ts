import { randomUUID } from 'crypto';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { inputFileField, readInputFile } from '../../files';
import { Operation } from '../../types';
import { transactionIdField } from './fields';

export const uploadToTransaction: Operation = {
	name: 'Upload to Transaction',
	value: 'uploadToTransaction',
	action: 'Upload an attachment to a transaction',
	description: 'Upload a file and attach it to a transaction',
	fields: [transactionIdField, inputFileField],
	async execute(itemIndex) {
		const transactionId = this.getNodeParameter('transactionId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `transactions/${encodePathSegment(transactionId)}/attachments`,
			body: await readInputFile.call(this, itemIndex),
			idempotencyKey: randomUUID(),
			itemIndex,
		});
		// Qonto processes the file in the background and returns no data
		return { success: true, transaction_id: transactionId };
	},
};
