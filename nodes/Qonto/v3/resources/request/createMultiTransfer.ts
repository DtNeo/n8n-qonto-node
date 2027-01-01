import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { idempotencyKeyField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { toIban } from '../../payments';
import { readTransfers, toOptionalFields, transferListFields } from '../../transferList';
import { Operation } from '../../types';

export const createMultiTransfer: Operation = {
	name: 'Create Multi Transfer Request',
	value: 'createMultiTransfer',
	action: 'Create a request for many transfers',
	description: 'Prepare up to 400 transfers that somebody then approves or declines together in the Qonto app',
	needsOAuth2: true,
	fields: [
		...transferListFields,
		{
			displayName: 'Note',
			name: 'note',
			type: 'string',
			required: true,
			default: '',
			description: 'Tells the approver what the transfers are for',
		},
		idempotencyKeyField('request'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ displayName: 'Debit IBAN', name: 'debitIban', type: 'string', default: '' },
				{
					displayName: 'Scheduled Date',
					name: 'scheduledDate',
					type: 'dateTime',
					default: '',
					description: 'The day of all transfers, if they are approved',
				},
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const transfers = await readTransfers.call(this, itemIndex);
		if (transfers.some(({ scheduledDate }) => scheduledDate)) {
			throw new NodeOperationError(this.getNode(), 'All transfers of a request have the same date', {
				itemIndex,
				description: 'Remove "scheduled_date" from the list and use the field "Scheduled Date".',
			});
		}
		const { request_multi_transfer: request } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'requests/multi_transfers',
			body: {
				request_multi_transfer: {
					note: readText(this, 'note', itemIndex),
					transfers: transfers.map((transfer) => ({
						credit_account_name: transfer.payee.name,
						credit_iban: transfer.payee.iban,
						credit_account_currency: 'EUR',
						amount: transfer.amount,
						currency: 'EUR',
						reference: transfer.reference,
						...toOptionalFields(transfer),
					})),
					...withoutEmpty({
						debit_iban: toIban(fields.debitIban),
						scheduled_date:
							fields.scheduledDate && toCalendarDate(fields.scheduledDate, this.getTimezone()),
					}),
				},
			},
			idempotencyKey,
			itemIndex,
		});
		return request;
	},
};
