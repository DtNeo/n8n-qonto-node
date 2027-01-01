import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields, sortField, withoutEmpty } from '../../fields';
import { toIban, toList } from '../../payments';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many beneficiaries',
	description: 'Get the people and companies you can send SEPA transfers to',
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'IBANs',
				name: 'ibans',
				type: 'string',
				default: '',
				description: 'One or more IBANs, separated by commas',
			},
			{
				displayName: 'Only Trusted',
				name: 'trusted',
				type: 'boolean',
				default: true,
				description: 'Whether to return trusted beneficiaries, or only those that are not trusted',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Declined', value: 'declined' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Validated', value: 'validated' },
				],
				default: [],
			},
		]),
		sortField([{ name: 'Updated Date', value: 'updated_at' }]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'sepa/beneficiaries',
			key: 'beneficiaries',
			query: withoutEmpty({
				iban: toList(filters.ibans).map(toIban),
				status: filters.statuses,
				trusted: filters.trusted,
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
