import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import {
	choiceField,
	dateRangeFields,
	filtersField,
	getDateRanges,
	getLimit,
	returnAllFields,
	withoutEmpty,
} from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many international transfers',
	description: 'Get the international transfers, with the newest first',
	needsOAuth2: true,
	fields: [
		...returnAllFields,
		filtersField([
			choiceField('Bank Account', 'bankAccountId', 'getBankAccounts'),
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Declined', value: 'declined' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Processing', value: 'processing' },
					{ name: 'Settled', value: 'settled' },
				],
				default: [],
			},
			...dateRangeFields('Updated', 'updated'),
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'international/transfers',
			key: 'transfers',
			query: withoutEmpty({
				bank_account_id: filters.bankAccountId,
				status: filters.statuses,
				...getDateRanges.call(this, filters, { updated: 'updated_at' }),
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
