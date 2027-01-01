import { Resource } from '../../types';
import { approve } from './approve';
import { createFlashCard, createVirtualCard } from './createCard';
import { createTransfer } from './createTransfer';
import { decline } from './decline';
import { getAll } from './getAll';

export const request: Resource = {
	name: 'Request',
	value: 'request',
	operations: [getAll, createTransfer, createVirtualCard, createFlashCard, approve, decline],
};
