import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { clientIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a client',
	description: 'Delete a client permanently',
	fields: [clientIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('clientId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `clients/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
