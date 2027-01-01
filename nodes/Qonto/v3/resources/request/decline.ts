import { encodePathSegment, qontoRequest } from '../../../shared';
import { idempotencyKeyField } from '../../fields';
import { Operation } from '../../types';
import { requestFields } from './fields';

export const decline: Operation = {
	name: 'Decline',
	value: 'decline',
	action: 'Decline a request',
	description: 'Decline a request of a member',
	needsOAuth2: true,
	fields: [
		...requestFields,
		{
			displayName: 'Reason',
			name: 'declinedNote',
			type: 'string',
			required: true,
			default: '',
			description: 'The member can read this text',
		},
		idempotencyKeyField('decision'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const type = this.getNodeParameter('requestType', itemIndex) as string;
		const id = this.getNodeParameter('requestId', itemIndex) as string;
		const response = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `requests/${encodePathSegment(type)}/${encodePathSegment(id)}/decline`,
			body: { declined_note: this.getNodeParameter('declinedNote', itemIndex) as string },
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		// The name of the only key depends on the type of the request
		return Object.values(response)[0] as typeof response;
	},
};
