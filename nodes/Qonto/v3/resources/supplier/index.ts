import { Resource } from '../../types';
import { create } from './create';
import { get } from './get';
import { getAll } from './getAll';
import { update } from './update';

export const supplier: Resource = {
	name: 'Supplier',
	value: 'supplier',
	operations: [getAll, get, create, update],
};
