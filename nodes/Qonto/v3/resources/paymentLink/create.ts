import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { toRate } from '../../documents';
import { withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { clientInvoiceIdField } from '../clientInvoice/fields';
import { methodsField } from './fields';

export const createForInvoice: Operation = {
	name: 'Create for Invoice',
	value: 'createForInvoice',
	action: 'Create a payment link for an invoice',
	description:
		'Create a link with which a client pays an invoice. The node reads the number, the client and the amount from the invoice.',
	needsOAuth2: true,
	fields: [clientInvoiceIdField, methodsField(true)],
	async execute(itemIndex) {
		const id = readText(this, 'clientInvoiceId', itemIndex);
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			endpoint: `client_invoices/${encodePathSegment(id)}`,
			itemIndex,
		});
		if (invoice.status !== 'unpaid') {
			throw new NodeOperationError(
				this.getNode(),
				`The invoice has the status "${invoice.status}", so nobody can pay it`,
				{ itemIndex, description: 'A payment link needs a final invoice that is not paid yet.' },
			);
		}

		const { name, first_name: firstName, last_name: lastName } = invoice.client ?? {};
		const { payment_link: link } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'payment_links',
			body: {
				payment_link: {
					invoice_id: id,
					invoice_number: invoice.number,
					debitor_name: name || [firstName, lastName].filter(Boolean).join(' '),
					amount: { value: invoice.total_amount?.value, currency: invoice.total_amount?.currency },
					potential_payment_methods: this.getNodeParameter('methods', itemIndex) as string[],
				},
			},
			itemIndex,
		});
		return link;
	},
};

export const createForItems: Operation = {
	name: 'Create for Items',
	value: 'createForItems',
	action: 'Create a payment link for items',
	description: 'Create a link for goods, services or donations without an invoice',
	needsOAuth2: true,
	fields: [
		{
			displayName: 'Items',
			name: 'items',
			type: 'fixedCollection',
			typeOptions: { multipleValues: true },
			placeholder: 'Add Item',
			default: {},
			options: [
				{
					displayName: 'Item',
					name: 'item',
					values: [
						{ displayName: 'Description', name: 'description', type: 'string', default: '' },
						{ displayName: 'Quantity', name: 'quantity', type: 'number', default: 1 },
						{ displayName: 'Title', name: 'title', type: 'string', required: true, default: '' },
						{
							displayName: 'Type',
							name: 'type',
							type: 'options',
							options: [
								{ name: 'Good', value: 'good' },
								{ name: 'Service', value: 'service' },
							],
							default: 'good',
						},
						{ displayName: 'Unit', name: 'unit', type: 'string', default: '', placeholder: 'e.g. hour' },
						{
							displayName: 'Unit Price in EUR (Without VAT)',
							name: 'unitPrice',
							type: 'number',
							typeOptions: { minValue: 0, numberPrecision: 2 },
							default: 0,
						},
						{
							displayName: 'VAT Rate (%)',
							name: 'vatRate',
							type: 'number',
							typeOptions: { minValue: 0, maxValue: 100, numberPrecision: 2 },
							default: 19,
						},
					],
				},
			],
		},
		methodsField(false),
		{
			displayName: 'Reusable',
			name: 'reusable',
			type: 'boolean',
			default: false,
			description: 'Whether more than one customer can pay with the link',
		},
	],
	async execute(itemIndex) {
		const { item: items = [] } = this.getNodeParameter('items', itemIndex) as { item?: IDataObject[] };
		if (items.length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one item', { itemIndex });
		}
		const { payment_link: link } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'payment_links',
			body: {
				payment_link: {
					items: items.map((item) =>
						withoutEmpty({
							title: item.title,
							type: item.type,
							description: item.description,
							quantity: item.quantity,
							measure_unit: item.unit,
							unit_price: { value: String(item.unitPrice), currency: 'EUR' },
							vat_rate: toRate(Number(item.vatRate)),
						}),
					),
					reusable: this.getNodeParameter('reusable', itemIndex) as boolean,
					potential_payment_methods: this.getNodeParameter('methods', itemIndex) as string[],
				},
			},
			itemIndex,
		});
		return link;
	},
};
