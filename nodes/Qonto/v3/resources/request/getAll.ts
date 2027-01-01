import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll, toUtc } from '../../../shared';
import { filtersField, getLimit, returnAllFields, sortField, withoutEmpty } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many requests',
	description: 'Get the requests of members, for example for a transfer or a card',
	fields: [
		...returnAllFields,
		filtersField([
			{ displayName: 'Created After', name: 'createdAfter', type: 'dateTime', default: '' },
			{ displayName: 'Processed After', name: 'processedAfter', type: 'dateTime', default: '' },
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Approved', value: 'approved' },
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Declined', value: 'declined' },
					{ name: 'Pending', value: 'pending' },
				],
				default: ['pending'],
			},
			{
				displayName: 'Types',
				name: 'types',
				type: 'multiOptions',
				options: [
					{ name: 'Expense Report', value: 'expense_report' },
					{ name: 'Flash Card', value: 'flash_card' },
					{ name: 'Multi Transfer', value: 'multi_transfer' },
					{ name: 'Transfer', value: 'transfer' },
					{ name: 'Virtual Card', value: 'virtual_card' },
				],
				default: [],
				description: 'Qonto only returns expense reports if they are selected here',
			},
		]),
		sortField([
			{ name: 'Created Date', value: 'created_at' },
			{ name: 'Processed Date', value: 'processed_at' },
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const toDate = (value: unknown) => (value ? toUtc(value, this.getTimezone()) : undefined);
		return await qontoRequestAll.call(this, {
			endpoint: 'requests',
			query: withoutEmpty({
				created_at_from: toDate(filters.createdAfter),
				processed_at_from: toDate(filters.processedAfter),
				status: filters.statuses,
				request_type: filters.types,
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
