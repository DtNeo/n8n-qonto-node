import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { productIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a product',
	description: 'Delete a product permanently',
	fields: [productIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('productId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `products/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
