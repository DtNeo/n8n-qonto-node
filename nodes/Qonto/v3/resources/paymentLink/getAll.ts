import { IDataObject } from 'n8n-workflow';

import { encodePathSegment, qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields, sortField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { paymentLinkIdField } from './fields';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many payment links',
	description: 'Get your payment links',
	needsOAuth2: true,
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Open', value: 'open' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Processing', value: 'processing' },
				],
				default: [],
			},
		]),
		{
			displayName: 'Sort By',
			name: 'sortBy',
			type: 'options',
			options: [
				{ name: 'Amount (Highest First)', value: 'amount:desc' },
				{ name: 'Amount (Lowest First)', value: 'amount:asc' },
				{ name: 'Expiration Date (Newest First)', value: 'expiration_date:desc' },
				{ name: 'Expiration Date (Oldest First)', value: 'expiration_date:asc' },
			],
			default: 'expiration_date:desc',
		},
	],
	async execute(itemIndex) {
		const { statuses } = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'payment_links',
			query: withoutEmpty({ status: statuses, sort_by: readText(this, 'sortBy', itemIndex) }),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};

export const getPayments: Operation = {
	name: 'Get Payments',
	value: 'getPayments',
	action: 'Get the payments of a payment link',
	description: 'Get the payments that customers made or started with a payment link',
	needsOAuth2: true,
	fields: [
		paymentLinkIdField,
		...returnAllFields,
		filtersField([
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Authorized', value: 'authorized' },
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Open', value: 'open' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Pending', value: 'pending' },
				],
				default: ['paid'],
			},
		]),
		sortField([{ name: 'Created Date', value: 'creation_date' }]),
	],
	async execute(itemIndex) {
		const { statuses } = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const id = encodePathSegment(readText(this, 'paymentLinkId', itemIndex));
		return await qontoRequestAll.call(this, {
			endpoint: `payment_links/${id}/payments`,
			key: 'payments',
			query: withoutEmpty({ status: statuses, sort_by: readText(this, 'sortBy', itemIndex) }),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
