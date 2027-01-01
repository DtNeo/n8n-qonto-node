import { encodePathSegment, qontoRequest } from '../../../shared';
import { bankAccountField } from '../../fields';
import { Operation } from '../../types';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a bank account',
	description: 'Get a bank account with its balance',
	fields: [bankAccountField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('bankAccountId', itemIndex) as string;
		const { bank_account: bankAccount } = await qontoRequest.call(this, {
			endpoint: `bank_accounts/${encodePathSegment(id)}`,
			itemIndex,
		});
		return bankAccount;
	},
};
