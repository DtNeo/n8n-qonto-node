import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a client',
	description: 'Delete a client permanently',
	fields: [clientIdField],
	async execute(itemIndex) {
		const id = readId(this, 'clientId', itemIndex);
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `clients/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
