import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { currencyField, getDocumentFields, itemsFields, otherFieldsField } from '../../documents';
import { withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { toIban, toList } from '../../payments';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from '../client/fields';
import {
	emailFields,
	ibanField,
	invoiceStatusField,
	mandateField,
	readItems,
	REFERENCES,
	referenceFields,
	termsField,
} from './fields';

const fields: INodeProperties[] = [
	clientIdField,
	{
		displayName: 'First Invoice',
		name: 'startDate',
		type: 'dateTime',
		required: true,
		default: '',
		description: 'The date of the first invoice. If this is today, Qonto creates it immediately.',
	},
	{
		displayName: 'Every',
		name: 'interval',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 1,
		description: 'For example 2 for every second month',
	},
	{
		displayName: 'Period',
		name: 'recurrence',
		type: 'options',
		 
		options: [
			{ name: 'Weeks', value: 'weekly' },
			{ name: 'Months', value: 'monthly' },
			{ name: 'Quarters', value: 'quarterly' },
			{ name: 'Years', value: 'yearly' },
		],
		default: 'monthly',
	},
	invoiceStatusField,
	...emailFields.map((field) => ({
		...field,
		required: ['sendTo', 'emailTitle'].includes(field.name),
		displayOptions: { show: { invoiceStatus: ['unpaid'] } },
	})),
	termsField,
	{ ...ibanField, required: true },
	currencyField,
	...itemsFields(),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		options: [referenceFields[0], mandateField, otherFieldsField, ...referenceFields.slice(1)],
	},
];

function readBody(this: IExecuteFunctions, itemIndex: number): IDataObject {
	const currency = readText(this, 'currency', itemIndex);
	const status = readText(this, 'invoiceStatus', itemIndex);
	const more = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
	return {
		client_id: readId(this, 'clientId', itemIndex),
		start_date: toCalendarDate(this.getNodeParameter('startDate', itemIndex), this.getTimezone()),
		frequency: {
			value: this.getNodeParameter('interval', itemIndex) as number,
			recurrence: readText(this, 'recurrence', itemIndex),
		},
		payment_terms_days: this.getNodeParameter('paymentTerms', itemIndex) as number,
		invoice_status: status,
		currency,
		bank_account: { iban: toIban(this.getNodeParameter('iban', itemIndex)) },
		items: readItems(this, itemIndex, currency),
		...(status === 'unpaid' && {
			email_template: {
				send_to: toList(this.getNodeParameter('sendTo', itemIndex)),
				copy_to_self: this.getNodeParameter('copyToSelf', itemIndex) as boolean,
				...withoutEmpty({
					email_title: readText(this, 'emailTitle', itemIndex),
					email_body: readText(this, 'emailBody', itemIndex),
				}),
			},
		}),
		...(more.mandateId
			? { payment_methods: { direct_debit: { mandate_id: String(more.mandateId).trim() } } }
			: {}),
		...getDocumentFields.call(this, itemIndex, more, { texts: REFERENCES }),
	};
}

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a recurring invoice',
	description:
		'Let Qonto create the same invoice regularly. It continues until you cancel it or set an end date with "Update".',
	fields,
	async execute(itemIndex) {
		const { recurring_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'recurring_invoices',
			body: readBody.call(this, itemIndex),
			itemIndex,
		});
		return invoice;
	},
};

export const validate: Operation = {
	name: 'Validate',
	value: 'validate',
	action: 'Validate a recurring invoice',
	description: 'Check the details of a recurring invoice without creating it or sending an email',
	fields,
	async execute(itemIndex) {
		await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'recurring_invoices/validate',
			body: readBody.call(this, itemIndex),
			isReadOnly: true,
			itemIndex,
		});
		return { valid: true };
	},
};
