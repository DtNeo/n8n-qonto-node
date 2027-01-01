import { IDataObject } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { currencyField, getDocumentFields, getItems, itemsFields } from '../../documents';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from '../client/fields';
import { DATES, optionalFields, TEXTS } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a client invoice',
	description: 'Create a draft or a final invoice for a client',
	fields: [
		clientIdField,
		{
			displayName: 'Status',
			name: 'status',
			type: 'options',
			options: [
				{
					name: 'Draft',
					value: 'draft',
					description: 'The invoice can still be changed and deleted',
				},
				{
					name: 'Final',
					value: 'unpaid',
					description: 'The invoice receives its number and can no longer be changed',
				},
			],
			default: 'draft',
		},
		{
			displayName: 'Issue Date',
			name: 'issueDate',
			type: 'dateTime',
			required: true,
			default: '={{ $today }}',
		},
		{ displayName: 'Due Date', name: 'dueDate', type: 'dateTime', required: true, default: '' },
		{
			displayName: 'Payment IBAN',
			name: 'iban',
			type: 'string',
			required: true,
			default: '',
			description: 'Your account to which the client pays',
		},
		currencyField,
		...itemsFields(),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				...optionalFields,
				{
					displayName: 'Quote ID',
					name: 'quoteId',
					type: 'string',
					default: '',
					description: 'The quote that belongs to this invoice',
				},
			],
		},
	],
	async execute(itemIndex) {
		const currency = this.getNodeParameter('currency', itemIndex) as string;
		const date = (name: string) =>
			toCalendarDate(this.getNodeParameter(name, itemIndex), this.getTimezone());
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'client_invoices',
			body: {
				client_id: readId(this, 'clientId', itemIndex),
				status: this.getNodeParameter('status', itemIndex) as string,
				issue_date: date('issueDate'),
				due_date: date('dueDate'),
				currency,
				payment_methods: {
					iban: (this.getNodeParameter('iban', itemIndex) as string).replace(/\s/g, ''),
				},
				items: getItems.call(this, itemIndex, currency),
				...getDocumentFields.call(
					this,
					itemIndex,
					this.getNodeParameter('additionalFields', itemIndex) as IDataObject,
					{ dates: DATES, texts: { ...TEXTS, quoteId: 'quote_id' } },
				),
			},
			itemIndex,
		});
		return invoice;
	},
};
