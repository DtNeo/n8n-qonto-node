import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';

export const getMethods: Operation = {
	name: 'Get Payment Methods',
	value: 'getMethods',
	action: 'Get the payment methods of payment links',
	description: 'Get which payment methods are enabled for your organization',
	needsOAuth2: true,
	fields: [],
	async execute(itemIndex) {
		const { payment_link_payment_methods: methods } = await qontoRequest.call(this, {
			endpoint: 'payment_links/payment_methods',
			itemIndex,
		});
		return methods;
	},
};

export const getStatus: Operation = {
	name: 'Get Activation Status',
	value: 'getStatus',
	action: 'Get the activation status of payment links',
	description: 'Get whether your organization can use payment links. They are activated in the Qonto app.',
	needsOAuth2: true,
	fields: [],
	async execute(itemIndex) {
		return await qontoRequest.call(this, { endpoint: 'payment_links/organizations/me', itemIndex });
	},
};
