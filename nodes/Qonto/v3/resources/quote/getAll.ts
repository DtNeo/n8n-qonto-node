import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import {
	dateRangeFields,
	filtersField,
	getDateRanges,
	getLimit,
	returnAllFields,
	sortField,
	withoutEmpty,
} from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many quotes',
	description: 'Get the quotes for your clients',
	fields: [
		...returnAllFields,
		filtersField([
			...dateRangeFields('Created', 'created'),
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Approved', value: 'approved' },
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Pending Approval', value: 'pending_approval' },
				],
				default: [],
			},
		]),
		sortField([{ name: 'Created Date', value: 'created_at' }]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'quotes',
			query: {
				filter: withoutEmpty({
					status: filters.statuses,
					...getDateRanges.call(this, filters, { created: 'created_at' }),
				}),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
