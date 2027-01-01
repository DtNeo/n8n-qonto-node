import { qontoRequest } from '../../../shared';
import { amountField, readAmount } from '../../payments';
import { Operation } from '../../types';
import { readTarget, targetFields } from './fields';

export const set: Operation = {
	name: 'Create or Update',
	value: 'upsert',
	action: 'Create or update a cash flow target',
	description: 'Create a new record, or update the current one if it already exists (upsert)',
	fields: [...targetFields, amountField],
	async execute(itemIndex) {
		const { cash_flow_targets: targets } = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint: 'cash_flow_targets',
			body: {
				targets: [
					{
						...readTarget.call(this, itemIndex),
						amount: { value: readAmount.call(this, itemIndex), currency: 'EUR' },
					},
				],
			},
			itemIndex,
		});
		return targets;
	},
};
