import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import {
	currencyField,
	getDocumentFields,
	globalDiscountField,
	itemsFields,
	otherFieldsField,
} from '../../documents';
import { withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { toIban, toList } from '../../payments';
import { Operation } from '../../types';
import {
	emailFields,
	ibanField,
	invoiceStatusField,
	mandateField,
	readItems,
	recurringInvoiceIdField,
	REFERENCES,
	referenceFields,
	termsField,
} from './fields';

const pick = (source: IDataObject, names: string[]): IDataObject =>
	withoutEmpty(Object.fromEntries(names.map((name) => [name, source[name]])) as IDataObject);

/** The current values in the format of an update, in which Qonto clears every missing field. */
function toBody(current: IDataObject): IDataObject {
	return {
		...pick(current, [
			'client_id',
			'start_date',
			'end_date',
			'currency',
			'payment_terms_days',
			'invoice_status',
			'frequency',
			'email_template',
			'purchase_order',
			'project_reference',
			'contract_reference',
			'terms_and_conditions',
			'header',
			'footer',
			'discount',
			'payment_link',
			'payment_reporting',
		]),
		bank_account: pick((current.bank_account ?? {}) as IDataObject, ['iban']),
		items: (current.items as IDataObject[]).map((item) =>
			pick(item, [
				'title',
				'description',
				'quantity',
				'unit',
				'unit_price',
				'vat_rate',
				'vat_exemption_code',
				'discount',
			]),
		),
	};
}

export const update: Operation = {
	name: 'Update',
	value: 'update',
	isLockedForAgents: true,
	action: 'Update a recurring invoice',
	description: 'Change future invoices and keep the other settings. Invoices that already exist stay the same.',
	fields: [
		recurringInvoiceIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				referenceFields[0],
				invoiceStatusField,
				mandateField,
				globalDiscountField,
				{
					displayName: 'End Date',
					name: 'endDate',
					type: 'dateTime',
					default: '',
					description: 'Qonto creates no invoices after this day',
				},
				{ displayName: 'Footer', name: 'footer', type: 'string', default: '' },
				{ displayName: 'Header', name: 'header', type: 'string', default: '' },
				emailFields[2],
				otherFieldsField,
				ibanField,
				termsField,
				...referenceFields.slice(1),
				emailFields[3],
				emailFields[1],
				{
					displayName: 'Terms and Conditions',
					name: 'terms',
					type: 'string',
					typeOptions: { rows: 3 },
					default: '',
				},
				emailFields[0],
			],
		},
		{
			displayName: 'Replace Items',
			name: 'replaceItems',
			type: 'boolean',
			default: false,
			description: 'Whether to replace all items of the recurring invoice',
		},
		...[currencyField, ...itemsFields()].map((field) => ({
			...field,
			displayOptions: { show: { ...field.displayOptions?.show, replaceItems: [true] } },
		})),
	],
	async execute(itemIndex) {
		const fields = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		const changes: IDataObject = {
			...withoutEmpty({
				invoice_status: fields.invoiceStatus,
				payment_terms_days: fields.paymentTerms,
			}),
			...getDocumentFields.call(this, itemIndex, fields, {
				dates: { endDate: 'end_date' },
				texts: { ...REFERENCES, footer: 'footer', header: 'header', terms: 'terms_and_conditions' },
			}),
		};
		if (fields.iban) changes.bank_account = { iban: toIban(fields.iban) };
		if (fields.mandateId) {
			changes.payment_methods = { direct_debit: { mandate_id: String(fields.mandateId).trim() } };
		}
		if (this.getNodeParameter('replaceItems', itemIndex) as boolean) {
			const currency = readText(this, 'currency', itemIndex);
			changes.currency = currency;
			changes.items = readItems(this, itemIndex, currency);
		}
		const email = withoutEmpty({
			send_to: toList(fields.sendTo),
			email_title: fields.emailTitle,
			email_body: fields.emailBody,
			copy_to_self: fields.copyToSelf,
		});
		if (Object.keys({ ...changes, ...email }).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}

		const endpoint = `recurring_invoices/${encodePathSegment(readText(this, 'recurringInvoiceId', itemIndex))}`;
		const { recurring_invoice: current } = await qontoRequest.call(this, { endpoint, itemIndex });
		if (Object.keys(email).length > 0) {
			changes.email_template = { ...(current.email_template ?? {}), ...email };
		}
		const { recurring_invoice: invoice } = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint,
			body: { ...toBody(current), ...changes },
			itemIndex,
		});
		return invoice;
	},
};
