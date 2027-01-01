import { Resource } from '../../types';
import { create } from './create';
import { get } from './get';
import { getAll } from './getAll';
import { remove } from './remove';

export const product: Resource = {
	name: 'Product',
	value: 'product',
	operations: [
		getAll,
		get,
		create,
		remove,
	],
};
