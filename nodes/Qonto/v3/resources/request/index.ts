import { Resource } from '../../types';
import { approve } from './approve';
import { createTransfer } from './createTransfer';
import { decline } from './decline';
import { getAll } from './getAll';

export const request: Resource = {
	name: 'Request',
	value: 'request',
	operations: [getAll, createTransfer, approve, decline],
};
