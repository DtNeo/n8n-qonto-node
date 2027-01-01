import { qontoRequestAll } from '../../../shared';
import { getLimit, returnAllFields } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many bank accounts',
	description: 'Get the bank accounts of the organization with their balances',
	fields: [...returnAllFields],
	async execute(itemIndex) {
		return await qontoRequestAll.call(this, {
			endpoint: 'bank_accounts',
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
