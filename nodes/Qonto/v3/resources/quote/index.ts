import { Resource } from '../../types';
import { create } from './create';
import { get } from './get';
import { getAll } from './getAll';
import { remove } from './remove';
import { send } from './send';
import { update } from './update';

export const quote: Resource = {
	name: 'Quote',
	value: 'quote',
	operations: [
		getAll,
		get,
		create,
		update,
		remove,
		send,
	],
};
