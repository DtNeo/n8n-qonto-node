import { Resource } from '../../types';
import { getAll } from './getAll';

export const request: Resource = {
	name: 'Request',
	value: 'request',
	operations: [getAll],
};
