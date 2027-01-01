import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll, toCalendarDate } from '../../../shared';
import { dateRangeFields, filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many statements',
	description: 'Get the monthly statements of the bank accounts',
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Bank Account Names or IDs',
				name: 'bankAccountIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getBankAccounts' },
				default: [],
				description:
					'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			...dateRangeFields('Period', 'period'),
		]),
		{
			displayName: 'Sort By',
			name: 'sortBy',
			type: 'options',
			options: [
				{ name: 'Period (Newest First)', value: 'period:desc' },
				{ name: 'Period (Oldest First)', value: 'period:asc' },
			],
			default: 'period:desc',
		},
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const toDate = (value: unknown) => (value ? toCalendarDate(value, this.getTimezone()) : undefined);
		return await qontoRequestAll.call(this, {
			endpoint: 'statements',
			query: withoutEmpty({
				bank_account_ids: filters.bankAccountIds,
				period_from: toDate(filters.periodAfter),
				period_to: toDate(filters.periodBefore),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
