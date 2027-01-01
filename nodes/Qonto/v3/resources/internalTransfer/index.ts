import { Resource } from '../../types';
import { create } from './create';

export const internalTransfer: Resource = {
	name: 'Internal Transfer',
	value: 'internalTransfer',
	operations: [create],
};
