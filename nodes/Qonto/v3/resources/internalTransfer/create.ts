import { qontoRequest } from '../../../shared';
import { duplicateFields, findInternalTransfer, sendOnce } from '../../duplicates';
import { idempotencyKeyField } from '../../fields';
import { amountField, readAmount, toIban } from '../../payments';
import { Operation } from '../../types';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create an internal transfer',
	description: 'Move money between two of your own Qonto accounts',
	fields: [
		{
			displayName: 'From IBAN',
			name: 'debitIban',
			type: 'string',
			required: true,
			default: '',
			description: 'The account to take the money from',
		},
		{
			displayName: 'To IBAN',
			name: 'creditIban',
			type: 'string',
			required: true,
			default: '',
			description: 'The account that receives the money',
		},
		amountField,
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, at most 99 characters',
		},
		...duplicateFields,
		idempotencyKeyField('transfer'),
	],
	async execute(itemIndex, { idempotencyKeys, sentPayments: sent }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();

		// Check all input before the first request
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const transfer = {
			debit_iban: read('debitIban').replace(/\s/g, ''),
			credit_iban: read('creditIban').replace(/\s/g, ''),
			reference: read('reference'),
			amount: readAmount.call(this, itemIndex),
			currency: 'EUR',
		};
		const payment = { iban: transfer.credit_iban, amount: transfer.amount, reference: transfer.reference };
		return await sendOnce(this, itemIndex, {
			kind: `internal ${toIban(transfer.debit_iban)}`,
			payment,
			sent,
			find: async () => await findInternalTransfer.call(this, itemIndex, payment, toIban(transfer.debit_iban)),
			prepare: async () => undefined,
			send: async () => {
				const { internal_transfer: internalTransfer } = await qontoRequest.call(this, {
					method: 'POST',
					endpoint: 'internal_transfers',
					body: { internal_transfer: transfer },
					idempotencyKey,
					itemIndex,
				});
				return internalTransfer;
			},
		});
	},
};
