import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import {
	dateRangeFields,
	filtersField,
	getDateRanges,
	getLimit,
	returnAllFields,
	sortField,
} from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many credit notes',
	description: 'Get the credit notes for your clients',
	fields: [
		...returnAllFields,
		filtersField([
			...dateRangeFields('Created', 'created'),
		]),
		sortField([{ name: 'Created Date', value: 'created_at' }]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'credit_notes',
			query: {
				filter: getDateRanges.call(this, filters, { created: 'created_at' }),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
