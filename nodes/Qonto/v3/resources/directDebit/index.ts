import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, idField, returnAllFields, withoutEmpty } from '../../fields';
import { idOperation } from '../../operations';
import { Operation, Resource } from '../../types';
import { create } from './create';

const directDebitIdField = idField('Direct Debit ID', 'directDebitId', 'The UUID of the direct debit');

const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many direct debits',
	description: 'Get what is collected from your clients once or regularly',
	needsOAuth2: true,
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'In Progress', value: 'in_progress' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'Waiting for Signature', value: 'pending_mandate_signature' },
				],
				default: [],
			},
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'sepa/direct_debit_subscriptions',
			key: 'direct_debit_subscriptions',
			query: withoutEmpty({ status: filters.statuses }),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};

export const directDebit: Resource = {
	name: 'Direct Debit',
	value: 'directDebit',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a direct debit',
			description: 'Get a direct debit with the date of its next collection',
			needsOAuth2: true,
			idField: directDebitIdField,
			endpoint: (id) => `sepa/direct_debit_subscriptions/${id}`,
			key: 'direct_debit_subscription',
		}),
		create,
		idOperation({
			name: 'Cancel',
			value: 'cancel',
			action: 'Cancel a direct debit',
			description: 'Stop all further collections. Those that are already at the bank of the client still take place.',
			needsOAuth2: true,
			idField: directDebitIdField,
			method: 'POST',
			endpoint: (id) => `sepa/direct_debit_subscriptions/${id}/cancel`,
			key: 'direct_debit_subscription',
		}),
	],
};
