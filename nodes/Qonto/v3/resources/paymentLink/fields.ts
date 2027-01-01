import { INodeProperties } from 'n8n-workflow';

import { idField } from '../../fields';

export const paymentLinkIdField = idField('Payment Link ID', 'paymentLinkId', 'The UUID of the payment link');

export const methodsField = (withBankTransfer: boolean): INodeProperties => ({
	displayName: 'Payment Methods',
	name: 'methods',
	type: 'multiOptions',
	required: true,
	options: [
		{ name: 'Apple Pay', value: 'apple_pay' },
		...(withBankTransfer ? [{ name: 'Bank Transfer', value: 'bank_transfer' }] : []),
		{ name: 'Credit Card', value: 'credit_card' },
	],
	default: ['credit_card'],
	description: 'Each method must be enabled for your organization, see "Get Payment Methods"',
});
