import { Resource } from '../../types';
import { getAll } from './getAll';
import { remove } from './remove';
import { set } from './set';

export const cashFlowTarget: Resource = {
	name: 'Cash Flow Target',
	value: 'cashFlowTarget',
	operations: [getAll, set, remove],
};
