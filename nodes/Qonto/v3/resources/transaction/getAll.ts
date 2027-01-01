import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import {
	bankAccountField,
	dateRangeFields,
	filtersField,
	getDateRanges,
	getLimit,
	returnAllFields,
	sortField,
	withoutEmpty,
} from '../../fields';
import { Operation } from '../../types';
import { includeField } from './includes';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many transactions',
	description: 'Get the transactions of a bank account',
	fields: [
		bankAccountField,
		...returnAllFields,
		includeField,
		filtersField([
			...dateRangeFields('Created', 'created'),
			...dateRangeFields('Emitted', 'emitted'),
			{
				displayName: 'Operation Types',
				name: 'operationTypes',
				type: 'multiOptions',
				options: [
					{ name: 'Account Remuneration', value: 'account_remuneration' },
					{ name: 'Card Payment', value: 'card' },
					{ name: 'Card Payout (Tap to Pay)', value: 'card_acquirer_payout' },
					{ name: 'Check', value: 'cheque' },
					{ name: 'Direct Debit', value: 'direct_debit' },
					{ name: 'Direct Debit Collection', value: 'direct_debit_collection' },
					{ name: 'Direct Debit Hold', value: 'direct_debit_hold' },
					{ name: 'Financing Installment', value: 'financing_installment' },
					{ name: 'Incoming Transfer', value: 'income' },
					{ name: 'Incoming Transfer (SWIFT)', value: 'swift_income' },
					{ name: 'Outgoing Transfer', value: 'transfer' },
					{ name: 'Pay Later', value: 'pay_later' },
					{ name: 'Qonto Fee', value: 'qonto_fee' },
					{ name: 'Recall', value: 'recall' },
				],
				default: [],
			},
			...dateRangeFields('Settled', 'settled'),
			{
				displayName: 'Side',
				name: 'side',
				type: 'options',
				options: [
					{ name: 'Incoming (Credit)', value: 'credit' },
					{ name: 'Outgoing (Debit)', value: 'debit' },
				],
				default: 'credit',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Completed', value: 'completed' },
					{ name: 'Declined', value: 'declined' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Reversed', value: 'reversed' },
				],
				default: ['completed'],
				description: 'Qonto only returns completed transactions if this filter is not set',
			},
			...dateRangeFields('Updated', 'updated'),
			{
				displayName: 'With Attachments',
				name: 'withAttachments',
				type: 'boolean',
				default: true,
				description: 'Whether to return transactions with attachments (on) or without (off)',
			},
		]),
		sortField([
			{ name: 'Settled Date', value: 'settled_at' },
			{ name: 'Created Date', value: 'created_at' },
			{ name: 'Emitted Date', value: 'emitted_at' },
			{ name: 'Updated Date', value: 'updated_at' },
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'transactions',
			query: withoutEmpty({
				bank_account_id: this.getNodeParameter('bankAccountId', itemIndex),
				includes: this.getNodeParameter('includes', itemIndex),
				sort_by: this.getNodeParameter('sortBy', itemIndex),
				operation_type: filters.operationTypes,
				side: filters.side,
				status: filters.statuses,
				with_attachments: filters.withAttachments,
				...getDateRanges.call(this, filters, {
					created: 'created_at',
					emitted: 'emitted_at',
					settled: 'settled_at',
					updated: 'updated_at',
				}),
			} as IDataObject),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
