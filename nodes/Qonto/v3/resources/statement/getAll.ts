import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll, toCalendarDate } from '../../../shared';
import { dateRangeFields, filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { Operation } from '../../types';

// Qonto ignores a single limit and returns all statements, so the node always sends both
const FIRST_MONTH = '01-1970';
const LAST_MONTH = '12-2099';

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
			...dateRangeFields('Period', 'period').map((field) => ({
				...field,
				description: 'Statements are monthly, so only the month counts. The month itself is included.',
			})),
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
		/** Qonto expects the month as MM-YYYY. */
		const toPeriod = (value: unknown, fallback: string) => {
			if (!value) return fallback;
			const [year, month] = toCalendarDate(value, this.getTimezone()).split('-');
			return `${month}-${year}`;
		};
		const hasPeriod = filters.periodAfter || filters.periodBefore;
		return await qontoRequestAll.call(this, {
			endpoint: 'statements',
			query: withoutEmpty({
				bank_account_ids: filters.bankAccountIds,
				...(hasPeriod && {
					period_from: toPeriod(filters.periodAfter, FIRST_MONTH),
					period_to: toPeriod(filters.periodBefore, LAST_MONTH),
				}),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
