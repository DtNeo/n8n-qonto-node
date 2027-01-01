import { qontoRequest } from '../../../shared';
import { idempotencyKeyField } from '../../fields';
import { amountField, readAmount } from '../../payments';
import { Operation } from '../../types';

export const create: Operation = {
	name: 'Create',
	value: 'create',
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
		idempotencyKeyField('transfer'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();

		const { internal_transfer: internalTransfer } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'internal_transfers',
			body: {
				internal_transfer: {
					debit_iban: read('debitIban').replace(/\s/g, ''),
					credit_iban: read('creditIban').replace(/\s/g, ''),
					reference: read('reference'),
					amount: readAmount.call(this, itemIndex),
					currency: 'EUR',
				},
			},
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		return internalTransfer;
	},
};
