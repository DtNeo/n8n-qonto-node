import { Resource } from '../../types';
import { get } from './get';
import { getAll } from './getAll';

export const label: Resource = {
	name: 'Label',
	value: 'label',
	operations: [getAll, get],
};
