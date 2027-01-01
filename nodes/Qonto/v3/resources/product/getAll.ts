import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many products',
	description: 'Get the goods and services of your product catalog',
	fields: [
		...returnAllFields,
		filtersField([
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
		]),
		{
			displayName: 'Sort By',
			name: 'sortBy',
			type: 'options',
			options: [
				{ name: 'Created Date (Newest First)', value: 'created_at:desc' },
				{ name: 'Created Date (Oldest First)', value: 'created_at:asc' },
				{ name: 'Title (A to Z)', value: 'title:asc' },
				{ name: 'Title (Z to A)', value: 'title:desc' },
			],
			default: 'title:asc',
		},
	],
	async execute(itemIndex) {
		const { type } = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'products',
			query: {
				filter: withoutEmpty({ type }),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
