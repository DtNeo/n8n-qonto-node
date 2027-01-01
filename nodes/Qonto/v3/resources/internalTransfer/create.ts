import { NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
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
		{
			displayName: 'Amount (EUR)',
			name: 'amount',
			type: 'string',
			required: true,
			default: '',
			placeholder: 'e.g. 1250.50',
			description: 'The amount in euros, with a dot and at most two decimals',
		},
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, at most 99 characters',
		},
		{
			displayName: 'Idempotency Key',
			name: 'idempotencyKey',
			type: 'string',
			default: '',
			placeholder: 'e.g. {{ $json.invoiceId }}',
			description:
				'A unique value for this transfer, such as an invoice ID. Qonto makes only one transfer if it receives the same key again within 30 minutes. A random key is used if this is empty.',
		},
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();

		const amount = read('amount');
		if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
			throw new NodeOperationError(this.getNode(), `"${amount}" is not a valid amount`, {
				itemIndex,
				description: 'Enter a positive number with a dot and at most two decimals, for example 1250.50.',
			});
		}

		const { internal_transfer: internalTransfer } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'internal_transfers',
			body: {
				internal_transfer: {
					debit_iban: read('debitIban').replace(/\s/g, ''),
					credit_iban: read('creditIban').replace(/\s/g, ''),
					reference: read('reference'),
					amount,
					currency: 'EUR',
				},
			},
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		return internalTransfer;
	},
};
