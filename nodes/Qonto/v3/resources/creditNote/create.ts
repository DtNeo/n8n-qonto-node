import { IDataObject } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import {
	currencyField,
	getDocumentFields,
	getItems,
	globalDiscountField,
	itemsFields,
	otherFieldsField,
} from '../../documents';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from '../clientInvoice/fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a credit note',
	description: 'Credit a client invoice. Qonto cancels the invoice if the amounts are the same.',
	fields: [
		clientInvoiceIdField,
		{
			displayName: 'Issue Date',
			name: 'issueDate',
			type: 'dateTime',
			required: true,
			default: '={{ $today }}',
		},
		{ displayName: 'Reason', name: 'reason', type: 'string', required: true, default: '' },
		currencyField,
		...itemsFields('The quantity to credit. The node sends it to Qonto as a negative number.'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				globalDiscountField,
				{
					displayName: 'Number',
					name: 'number',
					type: 'string',
					default: '',
					description: 'Only needed if automatic numbering is turned off in Qonto',
				},
				otherFieldsField,
				{ displayName: 'Terms and Conditions', name: 'terms', type: 'string', typeOptions: { rows: 3 }, default: '' },
			],
		},
	],
	async execute(itemIndex) {
		const currency = this.getNodeParameter('currency', itemIndex) as string;
		const { credit_note: creditNote } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'credit_notes',
			body: {
				invoice_id: readId(this, 'clientInvoiceId', itemIndex),
				issue_date: toCalendarDate(this.getNodeParameter('issueDate', itemIndex), this.getTimezone()),
				reason: this.getNodeParameter('reason', itemIndex) as string,
				currency,
				items: getItems.call(this, itemIndex, currency, (item, { quantity }) => ({
					...item,
					quantity: String(-Math.abs(Number(quantity))),
				})),
				...getDocumentFields.call(
					this,
					itemIndex,
					this.getNodeParameter('additionalFields', itemIndex) as IDataObject,
					{ texts: { number: 'number', terms: 'terms_and_conditions' } },
				),
			},
			itemIndex,
		});
		return creditNote;
	},
};
