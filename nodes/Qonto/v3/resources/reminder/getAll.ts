import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields } from '../../fields';
import { toList } from '../../payments';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many reminder settings',
	description: 'Get the clients for whom Qonto sends reminders, with the reminders',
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
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const clientIds = toList(filters.clientIds);
		return await qontoRequestAll.call(this, {
			endpoint: 'reminders',
			// Qonto expects these IDs as one text
			query: clientIds.length > 0 ? { filter: { client_id: clientIds.join(',') } } : {},
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
