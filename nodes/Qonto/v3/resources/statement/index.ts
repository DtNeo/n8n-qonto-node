import { Resource } from '../../types';
import { get } from './get';
import { getAll } from './getAll';

export const statement: Resource = {
	name: 'Statement',
	value: 'statement',
	operations: [getAll, get],
};
