import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { quoteIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a quote',
	description: 'Delete a quote permanently',
	fields: [quoteIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('quoteId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `quotes/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
