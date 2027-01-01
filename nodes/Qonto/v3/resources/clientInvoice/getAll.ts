import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll, toCalendarDate } from '../../../shared';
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
	action: 'Get many client invoices',
	description: 'Get the invoices for your clients',
	fields: [
		...returnAllFields,
		filtersField([
			...dateRangeFields('Created', 'created'),
			...dateRangeFields('Due', 'due'),
			{
				displayName: 'Include Imported',
				name: 'includeImported',
				type: 'boolean',
				default: true,
				description: 'Whether to include invoices that were imported. Qonto leaves them out if this filter is not set.',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Unpaid', value: 'unpaid' },
				],
				default: ['unpaid'],
			},
			...dateRangeFields('Updated', 'updated'),
		]),
		sortField([{ name: 'Created Date', value: 'created_at' }]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const toDate = (value: unknown) => (value ? toCalendarDate(value, this.getTimezone()) : undefined);
		return await qontoRequestAll.call(this, {
			endpoint: 'client_invoices',
			query: {
				filter: withoutEmpty({
					status: filters.statuses,
					due_date_from: toDate(filters.dueAfter),
					due_date_to: toDate(filters.dueBefore),
					...getDateRanges.call(this, filters, { created: 'created_at', updated: 'updated_at' }),
				}),
				...(filters.includeImported !== undefined && { exclude_imported: !filters.includeImported }),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
