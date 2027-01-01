import { IDataObject } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { idempotencyKeyField, withoutEmpty } from '../../fields';
import { amountField, readAmount, readIban, toIban, toList } from '../../payments';
import { Operation } from '../../types';

export const createTransfer: Operation = {
	name: 'Create Transfer Request',
	value: 'createTransfer',
	action: 'Create a transfer request',
	description: 'Prepare a transfer that somebody then approves or declines in the Qonto app',
	needsOAuth2: true,
	fields: [
		{ displayName: 'Payee Name', name: 'payeeName', type: 'string', required: true, default: '' },
		{ displayName: 'Payee IBAN', name: 'payeeIban', type: 'string', required: true, default: '' },
		amountField,
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, at most 140 characters',
		},
		{
			displayName: 'Note',
			name: 'note',
			type: 'string',
			required: true,
			default: '',
			description: 'Tells the approver what the transfer is for',
		},
		idempotencyKeyField('request'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{
					displayName: 'Attachment IDs',
					name: 'attachmentIds',
					type: 'string',
					default: '',
					description: 'IDs from "Attachment > Upload", separated by commas',
				},
				{ displayName: 'Debit IBAN', name: 'debitIban', type: 'string', default: '' },
				{
					displayName: 'Scheduled Date',
					name: 'scheduledDate',
					type: 'dateTime',
					default: '',
					description: 'The day of the transfer, if it is approved',
				},
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const { request_transfer: request } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'requests/transfers',
			body: {
				request_transfer: {
					credit_account_name: read('payeeName'),
					credit_iban: readIban.call(this, read('payeeIban'), itemIndex),
					credit_account_currency: 'EUR',
					amount: readAmount.call(this, itemIndex),
					currency: 'EUR',
					reference: read('reference'),
					note: read('note'),
					...withoutEmpty({
						debit_iban: toIban(fields.debitIban),
						attachment_ids: toList(fields.attachmentIds),
						scheduled_date:
							fields.scheduledDate && toCalendarDate(fields.scheduledDate, this.getTimezone()),
					}),
				},
			},
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		return request;
	},
};
