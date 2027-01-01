import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll, toCalendarDate } from '../../../shared';
import { dateRangeFields, filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { toList } from '../../payments';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many recurring invoices',
	description: 'Get the recurring invoices, with the newest ones first',
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Client IDs',
				name: 'clientIds',
				type: 'string',
				default: '',
				description: 'One or more IDs, separated by commas',
			},
			{
				displayName: 'Client Invoice IDs',
				name: 'invoiceIds',
				type: 'string',
				default: '',
				description: 'Find the recurring invoices that created these invoices',
			},
			...dateRangeFields('Next Invoice', 'next'),
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Active', value: 'active' },
					{ name: 'Canceled', value: 'canceled' },
					{ name: 'Finished', value: 'finished' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'Suspended', value: 'suspended' },
				],
				default: ['active'],
			},
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const toDate = (value: unknown) => (value ? toCalendarDate(value, this.getTimezone()) : undefined);
		const filter = withoutEmpty({
			// Qonto expects several values as one text here
			status: ((filters.statuses ?? []) as string[]).join(','),
			client_id: toList(filters.clientIds).join(','),
			invoice_id: toList(filters.invoiceIds).join(','),
			next_invoice_date_from: toDate(filters.nextAfter),
			next_invoice_date_to: toDate(filters.nextBefore),
		});
		return await qontoRequestAll.call(this, {
			endpoint: 'recurring_invoices',
			query: { filter },
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
