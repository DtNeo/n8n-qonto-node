import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { productIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a product',
	description: 'Get a product by its ID',
	fields: [productIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('productId', itemIndex) as string;
		const { product } = await qontoRequest.call(this, {
			endpoint: `products/${encodePathSegment(id)}`,
			itemIndex,
		});
		return product;
	},
};
