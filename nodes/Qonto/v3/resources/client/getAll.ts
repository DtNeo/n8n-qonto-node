import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import {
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
	action: 'Get many clients',
	description: 'Get or search your clients',
	fields: [
		...returnAllFields,
		filtersField([
			{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '' },
			{
				displayName: 'Name Contains',
				name: 'name',
				type: 'string',
				default: '',
				description: 'At least two characters',
			},
			{ displayName: 'Tax Number', name: 'taxNumber', type: 'string', default: '' },
			...dateRangeFields('Updated', 'updated'),
			{ displayName: 'VAT Number', name: 'vatNumber', type: 'string', default: '' },
		]),
		{
			displayName: 'Sort By',
			name: 'sortBy',
			type: 'options',
			options: [
				{ name: 'Created Date (Newest First)', value: 'created_at:desc' },
				{ name: 'Created Date (Oldest First)', value: 'created_at:asc' },
				{ name: 'Name (A to Z)', value: 'name:asc' },
				{ name: 'Name (Z to A)', value: 'name:desc' },
				{ name: 'Updated Date (Newest First)', value: 'updated_at:desc' },
				{ name: 'Updated Date (Oldest First)', value: 'updated_at:asc' },
			],
			default: 'name:asc',
		},
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'clients',
			query: {
				filter: withoutEmpty({
					email: filters.email,
					name: filters.name,
					tax_identification_number: filters.taxNumber,
					vat_number: filters.vatNumber,
					...getDateRanges.call(this, filters, { updated: 'updated_at' }),
				}),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
