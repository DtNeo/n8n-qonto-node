import { Resource } from '../../types';
import { approve } from './approve';
import { createFlashCard, createVirtualCard } from './createCard';
import { createMultiTransfer } from './createMultiTransfer';
import { createTransfer } from './createTransfer';
import { decline } from './decline';
import { getAll } from './getAll';

export const request: Resource = {
	name: 'Request',
	value: 'request',
	operations: [getAll, createTransfer, createMultiTransfer, createVirtualCard, createFlashCard, approve, decline],
};
