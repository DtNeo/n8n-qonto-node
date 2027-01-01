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
	action: 'Get many supplier invoices',
	description: 'Get the invoices of your suppliers',
	fields: [
		...returnAllFields,
		filtersField([
			...dateRangeFields('Created', 'created'),
			{
				displayName: 'Due',
				name: 'due',
				type: 'options',
				options: [
					{ name: 'In the Future', value: 'future' },
					{ name: 'No Due Date', value: 'missing_date' },
					{ name: 'Today or Earlier', value: 'past_and_today' },
				],
				default: 'past_and_today',
			},
			{
				displayName: 'Exclude Credit Notes',
				name: 'excludeCreditNotes',
				type: 'boolean',
				default: true,
				description: 'Whether to leave out credit notes',
			},
			{
				displayName: 'Matched With Transactions',
				name: 'matched',
				type: 'boolean',
				default: true,
				description: 'Whether to return invoices with a matching transaction (on) or without one (off)',
			},
			{
				displayName: 'Missing Data',
				name: 'missingData',
				type: 'boolean',
				default: true,
				description: 'Whether to return invoices with missing data (on) or complete ones (off)',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Archived', value: 'archived' },
					{ name: 'Awaiting Payment', value: 'awaiting_payment' },
					{ name: 'Discarded', value: 'discarded' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Rejected', value: 'rejected' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'To Approve', value: 'to_approve' },
					{ name: 'To Pay', value: 'to_pay' },
					{ name: 'To Review', value: 'to_review' },
				],
				default: 'to_review',
			},
			{
				displayName: 'Supplier IDs',
				name: 'supplierIds',
				type: 'string',
				default: '',
				description: 'One or more supplier UUIDs, separated by commas',
			},
			...dateRangeFields('Updated', 'updated'),
		]),
		sortField([
			{ name: 'Created Date', value: 'created_at' },
			{ name: 'Updated Date', value: 'updated_at' },
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'supplier_invoices',
			query: {
				filter: withoutEmpty({
					status: filters.status,
					due_date: filters.due,
					exclude_credit_notes: filters.excludeCreditNotes,
					matched_transactions: filters.matched,
					missing_data: filters.missingData,
					supplier_id: String(filters.supplierIds ?? '')
						.split(',')
						.map((id) => id.trim())
						.filter(Boolean),
					...getDateRanges.call(this, filters, { created: 'created_at', updated: 'updated_at' }),
				}),
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
