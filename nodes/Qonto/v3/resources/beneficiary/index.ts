import { Resource } from '../../types';
import { create } from './create';
import { get } from './get';
import { getAll } from './getAll';
import { remove } from './remove';
import { trust } from './trust';
import { untrust } from './untrust';
import { update } from './update';

export const beneficiary: Resource = {
	name: 'Beneficiary',
	value: 'beneficiary',
	operations: [getAll, get, create, update, remove, trust, untrust],
};
