import { qontoRequestAll } from '../../../shared';
import { getLimit, returnAllFields } from '../../fields';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many members',
	description: 'Get the members of the organization',
	fields: [...returnAllFields],
	async execute(itemIndex) {
		return await qontoRequestAll.call(this, {
			endpoint: 'memberships',
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
