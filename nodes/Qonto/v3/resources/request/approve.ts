import { encodePathSegment, qontoRequest } from '../../../shared';
import { idempotencyKeyField, withoutEmpty } from '../../fields';
import { approvalField, toIban } from '../../payments';
import { Operation } from '../../types';
import { requestFields } from './fields';

export const approve: Operation = {
	name: 'Approve',
	value: 'approve',
	isLockedForAgents: true,
	action: 'Approve a request',
	description: 'Approve a request. Qonto always asks you to confirm this in the Qonto app.',
	needsOAuth2: true,
	fields: [
		...requestFields,
		{
			displayName: 'Debit IBAN',
			name: 'debitIban',
			type: 'string',
			default: '',
			description: 'The account that pays, or that the card belongs to. Qonto uses the main account if this is empty.',
		},
		approvalField,
		idempotencyKeyField('approval'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const type = this.getNodeParameter('requestType', itemIndex) as string;
		const id = this.getNodeParameter('requestId', itemIndex) as string;
		const response = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `requests/${encodePathSegment(type)}/${encodePathSegment(id)}/approve`,
			body: withoutEmpty({ debit_iban: toIban(this.getNodeParameter('debitIban', itemIndex)) }),
			idempotencyKey: idempotencyKeys.get(itemIndex),
			approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
			itemIndex,
		});
		// The name of the only key depends on the type of the request
		return Object.values(response)[0] as typeof response;
	},
};
