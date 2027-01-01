import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { transferIdField } from './fields';

export const cancel: Operation = {
	name: 'Cancel',
	value: 'cancel',
	action: 'Cancel a SEPA transfer',
	description: 'Cancel a transfer that Qonto has not processed yet',
	needsOAuth2: true,
	fields: [transferIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transferId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `sepa/transfers/${encodePathSegment(id)}/cancel`,
			itemIndex,
		});
		return { success: true, id };
	},
};
