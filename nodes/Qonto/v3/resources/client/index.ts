import { Resource } from '../../types';
import { create } from './create';
import { get } from './get';
import { getAll } from './getAll';
import { remove } from './remove';
import { update } from './update';

export const client: Resource = {
	name: 'Client',
	value: 'client',
	operations: [
		getAll,
		get,
		create,
		update,
		remove,
	],
};
