import { Resource } from '../../types';
import { get } from './get';
import { getAll } from './getAll';
import { getLinked } from './getLinked';

export const transaction: Resource = {
	name: 'Transaction',
	value: 'transaction',
	operations: [getAll, get, getLinked],
};
