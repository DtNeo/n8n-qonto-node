import { qontoRequest, toUtc } from '../../../shared';
import { readText } from '../../operations';
import { amountField, readAmount } from '../../payments';
import { Operation } from '../../types';

const noteField: Operation['fields'][number] = {
	displayName: 'Note',
	name: 'note',
	type: 'string',
	required: true,
	default: '',
	description: 'Tells the approver what the card is for',
};

export const createVirtualCard: Operation = {
	name: 'Create Virtual Card Request',
	value: 'createVirtualCard',
	action: 'Create a virtual card request',
	description: 'Ask for a virtual card for yourself, which somebody then approves or declines',
	needsOAuth2: true,
	fields: [
		{
			displayName: 'Card Type',
			name: 'cardLevel',
			type: 'options',
			options: [
				{ name: 'Virtual', value: 'virtual' },
				{ name: 'Virtual Partner', value: 'virtual_partner' },
			],
			default: 'virtual',
		},
		{ ...amountField, displayName: 'Monthly Payment Limit (EUR)', description: 'The limit in euros' },
		noteField,
	],
	async execute(itemIndex) {
		const { request_virtual_card: request } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'requests/virtual_cards',
			body: {
				request_virtual_card: {
					card_level: readText(this, 'cardLevel', itemIndex),
					payment_monthly_limit: readAmount.call(this, itemIndex),
					note: readText(this, 'note', itemIndex),
				},
			},
			itemIndex,
		});
		return request;
	},
};

export const createFlashCard: Operation = {
	name: 'Create Flash Card Request',
	value: 'createFlashCard',
	action: 'Create a flash card request',
	description: 'Ask for a virtual card with an end date for yourself, which somebody then approves or declines',
	needsOAuth2: true,
	fields: [
		{ ...amountField, displayName: 'Total Limit (EUR)', description: 'The limit in euros' },
		{
			displayName: 'Valid Until',
			name: 'expiresAt',
			type: 'dateTime',
			required: true,
			default: '',
			description: 'At most one year from now',
		},
		noteField,
	],
	async execute(itemIndex) {
		const { request_flash_card: request } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'requests/flash_cards',
			body: {
				request_flash_card: {
					payment_lifespan_limit: readAmount.call(this, itemIndex),
					pre_expires_at: toUtc(this.getNodeParameter('expiresAt', itemIndex), this.getTimezone()),
					note: readText(this, 'note', itemIndex),
				},
			},
			itemIndex,
		});
		return request;
	},
};
