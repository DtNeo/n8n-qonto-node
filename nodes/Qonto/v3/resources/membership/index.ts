import { Resource } from '../../types';
import { getAll } from './getAll';
import { getOwn } from './getOwn';
import { invite } from './invite';

export const membership: Resource = {
	name: 'Member',
	value: 'membership',
	operations: [getAll, getOwn, invite],
};
