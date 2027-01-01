import { encodePathSegment, qontoRequest } from '../../../shared';
import { bankAccountField, idempotencyKeyField } from '../../fields';
import { readText } from '../../operations';
import { approvalField } from '../../payments';
import { Operation } from '../../types';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a bank account',
	description: 'Open another account with its own IBAN. Depending on your Qonto plan, this may cost money.',
	needsOAuth2: true,
	fields: [
		{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
		idempotencyKeyField('account'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const { bank_account: account } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'bank_accounts',
			body: { bank_account: { name: readText(this, 'name', itemIndex) } },
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		return account;
	},
};

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a bank account',
	description: 'Change the name of an account',
	needsOAuth2: true,
	fields: [
		bankAccountField,
		{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
	],
	async execute(itemIndex) {
		const { bank_account: account } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `bank_accounts/${encodePathSegment(readText(this, 'bankAccountId', itemIndex))}`,
			body: { bank_account: { name: readText(this, 'name', itemIndex) } },
			itemIndex,
		});
		return account;
	},
};

export const close: Operation = {
	name: 'Close',
	value: 'close',
	isLockedForAgents: true,
	action: 'Close a bank account',
	description:
		'Close an account permanently. Its balance must be zero, and you have to confirm this in the Qonto app.',
	needsOAuth2: true,
	fields: [bankAccountField, approvalField],
	async execute(itemIndex) {
		const { bank_account: account } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `bank_accounts/${encodePathSegment(readText(this, 'bankAccountId', itemIndex))}/close`,
			approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
			itemIndex,
		});
		return account;
	},
};
