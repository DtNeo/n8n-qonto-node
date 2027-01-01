import { Resource } from '../../types';
import { getAll } from './getAll';

export const membership: Resource = {
	name: 'Member',
	value: 'membership',
	operations: [getAll],
};
