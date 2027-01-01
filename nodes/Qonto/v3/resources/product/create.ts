import { IDataObject } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { currencyField, toRate } from '../../documents';
import { withoutEmpty } from '../../fields';
import { Operation } from '../../types';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a product',
	description: 'Add a good or a service to your product catalog',
	fields: [
		{ displayName: 'Title', name: 'title', type: 'string', required: true, default: '' },
		{
			displayName: 'Type',
			name: 'type',
			type: 'options',
			options: [
				{ name: 'Good', value: 'good' },
				{ name: 'Service', value: 'service' },
			],
			default: 'service',
		},
		{
			displayName: 'Unit Price (Without VAT)',
			name: 'unitPrice',
			type: 'number',
			typeOptions: { minValue: 0, numberPrecision: 4 },
			required: true,
			default: 0,
		},
		currencyField,
		{
			displayName: 'VAT Rate (%)',
			name: 'vatRate',
			type: 'number',
			typeOptions: { minValue: 0, maxValue: 100, numberPrecision: 2 },
			required: true,
			default: 19,
		},
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ displayName: 'Description', name: 'description', type: 'string', default: '' },
				{
					displayName: 'Internal Note',
					name: 'internal_note',
					type: 'string',
					default: '',
					description: 'A note that clients do not see',
				},
				{ displayName: 'Unit', name: 'unit', type: 'string', default: '', placeholder: 'e.g. hour' },
				{
					displayName: 'VAT Exemption Code',
					name: 'vat_exemption_code',
					type: 'string',
					default: '',
					placeholder: 'e.g. S19.1',
					description: 'Only used if the VAT rate is 0',
				},
			],
		},
	],
	async execute(itemIndex) {
		const { product } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'products',
			body: {
				title: this.getNodeParameter('title', itemIndex) as string,
				type: this.getNodeParameter('type', itemIndex) as string,
				unit_price: {
					value: String(this.getNodeParameter('unitPrice', itemIndex)),
					currency: this.getNodeParameter('currency', itemIndex) as string,
				},
				vat_rate: toRate(this.getNodeParameter('vatRate', itemIndex) as number),
				...withoutEmpty(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			},
			itemIndex,
		});
		return product;
	},
};
