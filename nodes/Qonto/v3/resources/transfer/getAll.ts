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
import { toList } from '../../payments';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many SEPA transfers',
	description: 'Get the transfers to beneficiaries outside your organization',
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Beneficiary IDs',
				name: 'beneficiaryIds',
				type: 'string',
				default: '',
				description: 'One or more IDs, separated by commas',
			},
			...dateRangeFields('Scheduled', 'scheduled'),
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
		sortField([
			{ name: 'Updated Date', value: 'updated_at' },
			{ name: 'Scheduled Date', value: 'scheduled_date' },
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const toDate = (value: unknown) => (value ? toCalendarDate(value, this.getTimezone()) : undefined);
		return await qontoRequestAll.call(this, {
			endpoint: 'sepa/transfers',
			key: 'transfers',
			query: withoutEmpty({
				status: filters.statuses,
				beneficiary_ids: toList(filters.beneficiaryIds),
				scheduled_date_from: toDate(filters.scheduledAfter),
				scheduled_date_to: toDate(filters.scheduledBefore),
				...getDateRanges.call(this, filters, { updated: 'updated_at' }),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
