import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many suppliers',
	description: 'Get or search the suppliers of the organization, sorted by name',
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Name Contains',
				name: 'search',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Active', value: 'unarchived' },
					{ name: 'Archived', value: 'archived' },
					{ name: 'Draft', value: 'draft' },
				],
				default: ['unarchived'],
				description: 'Qonto only returns active suppliers if this filter is not set',
			},
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'suppliers/search',
			key: 'suppliers',
			search: {
				filter: withoutEmpty({ search: filters.search, statuses: filters.statuses }),
				sort: { field: 'name', direction: 'asc' },
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
