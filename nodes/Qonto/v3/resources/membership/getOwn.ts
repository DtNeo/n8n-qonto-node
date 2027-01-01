import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';

export const getOwn: Operation = {
	name: 'Get Own',
	value: 'getOwn',
	action: 'Get the own membership',
	description: 'Get the member who connected the account',
	needsOAuth2: true,
	fields: [],
	async execute(itemIndex) {
		const { membership } = await qontoRequest.call(this, { endpoint: 'membership', itemIndex });
		return membership;
	},
};
