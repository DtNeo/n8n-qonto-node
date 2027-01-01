import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { readTarget, targetFields } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a cash flow target',
	description: 'Delete the expected amount of a category for a month',
	fields: targetFields,
	async execute(itemIndex) {
		const target = readTarget.call(this, itemIndex);
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: 'cash_flow_targets',
			query: target,
			itemIndex,
		});
		return { deleted: true, ...target };
	},
};
