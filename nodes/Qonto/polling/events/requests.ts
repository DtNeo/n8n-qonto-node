import { INodeProperties } from 'n8n-workflow';

import { qontoRequestAll } from '../../shared';
import { PollingEvent } from '../types';

const typesField: INodeProperties = {
	displayName: 'Request Types',
	name: 'requestTypes',
	type: 'multiOptions',
	options: [
		{ name: 'Expense Report', value: 'expense_report' },
		{ name: 'Flash Card', value: 'flash_card' },
		{ name: 'Multi Transfer', value: 'multi_transfer' },
		{ name: 'Transfer', value: 'transfer' },
		{ name: 'Virtual Card', value: 'virtual_card' },
	],
	required: true,
	default: ['expense_report', 'flash_card', 'multi_transfer', 'transfer', 'virtual_card'],
};

export const requestCreated: PollingEvent = {
	name: 'New Request',
	value: 'requestCreated',
	description:
		'When a member makes a request, for example for a transfer. Needs the Business or Enterprise plan of Qonto.',
	fields: [typesField],
	memoryInDays: 30,
	async find({ updatedAfter, limit }) {
		const requests = await qontoRequestAll.call(this, {
			endpoint: 'requests',
			query: {
				request_type: this.getNodeParameter('requestTypes') as string[],
				...(updatedAfter && { created_at_from: updatedAfter }),
				sort_by: `created_at:${updatedAfter ? 'asc' : 'desc'}`,
			},
			limit,
		});
		return requests.map((request) => ({
			key: request.id as string,
			occurredAt: request.created_at as string,
			data: request,
		}));
	},
};
