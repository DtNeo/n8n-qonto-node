import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a client',
	description: 'Get a client by its ID',
	fields: [clientIdField],
	async execute(itemIndex) {
		const id = readId(this, 'clientId', itemIndex);
		const { client } = await qontoRequest.call(this, {
			endpoint: `clients/${encodePathSegment(id)}`,
			itemIndex,
		});
		return client;
	},
};
