import { encodePathSegment, qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { paymentLinkIdField } from './fields';

/** Qonto returns a single payment link without a name around it. */
const unwrap = (response: any) => response.payment_link ?? response;

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a payment link',
	description: 'Get a payment link with its status and its address',
	needsOAuth2: true,
	fields: [paymentLinkIdField],
	async execute(itemIndex) {
		const id = encodePathSegment(readText(this, 'paymentLinkId', itemIndex));
		return unwrap(await qontoRequest.call(this, { endpoint: `payment_links/${id}`, itemIndex }));
	},
};

export const deactivate: Operation = {
	name: 'Deactivate',
	value: 'deactivate',
	action: 'Deactivate a payment link',
	description: 'Make sure that nobody can pay with the link any more',
	needsOAuth2: true,
	fields: [paymentLinkIdField],
	async execute(itemIndex) {
		const id = encodePathSegment(readText(this, 'paymentLinkId', itemIndex));
		return unwrap(
			await qontoRequest.call(this, {
				method: 'PATCH',
				endpoint: `payment_links/${id}/deactivate`,
				itemIndex,
			}),
		);
	},
};
