import {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	jsonParse,
	NodeOperationError,
} from 'n8n-workflow';

import { encodePathSegment, qontoRequest, toCalendarDate } from '../shared';
import { stopAtDirectDebit } from './agents';
import { withoutEmpty } from './fields';
import { withDownload } from './files';

/** Fields and conversions shared by client invoices, credit notes and quotes. */

const discountFields: INodeProperties[] = [
	{
		displayName: 'Discount Type',
		name: 'discountType',
		type: 'options',
		options: [
			{ name: 'Amount', value: 'absolute' },
			{ name: 'None', value: '' },
			{ name: 'Percentage', value: 'percentage' },
		],
		default: '',
	},
	{
		displayName: 'Discount Value',
		name: 'discountValue',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 4 },
		default: 0,
		description: 'The amount, or the percentage such as 10 for 10%',
	},
];

export const currencyField: INodeProperties = {
	displayName: 'Currency',
	name: 'currency',
	type: 'string',
	required: true,
	default: 'EUR',
	description: 'Three-letter code of the currency for all items',
};

export const itemsFields = (quantityHint?: string): INodeProperties[] => [
	{
		displayName: 'Specify Items',
		name: 'itemsSource',
		type: 'options',
		options: [
			{ name: 'Using Fields Below', value: 'fields' },
			{ name: 'Using JSON', value: 'json' },
		],
		default: 'fields',
	},
	{
		displayName: 'Items',
		name: 'items',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, sortable: true },
		placeholder: 'Add Item',
		default: {},
		displayOptions: { show: { itemsSource: ['fields'] } },
		options: [
			{
				displayName: 'Item',
				name: 'item',
				values: [
					{
						displayName: 'Description',
						name: 'description',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Quantity',
						name: 'quantity',
						type: 'number',
						default: 1
					},
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
							required:	true,
						default: '',
					},
					{
						displayName: 'Unit',
						name: 'unit',
						type: 'string',
						default: '',
						placeholder: 'e.g. hour',
					},
					{
						displayName: 'Unit Price (Without VAT)',
						name: 'unitPrice',
						type: 'number',
						default: 0
					},
					{
						displayName: 'VAT Exemption Code',
						name: 'vatExemptionReason',
						type: 'string',
						default: '',
						placeholder: 'e.g. S19.1',
						description: 'Only used if the VAT rate is 0. The Qonto documentation lists the codes of each country.',
					},
					{
						displayName: 'VAT Rate (%)',
						name: 'vatRate',
						type: 'number',
						default: 19
					},
				],
			},
		],
	},
	{
		displayName: 'Items (JSON)',
		name: 'itemsJson',
		type: 'json',
		required: true,
		default: '',
		displayOptions: { show: { itemsSource: ['json'] } },
		placeholder:
			'[{ "title": "Consulting", "quantity": "2", "unit_price": { "value": "100.00", "currency": "EUR" }, "vat_rate": "0.19" }]',
		description: 'A list of items in the format of the Qonto API, where a VAT rate of 19% is written as "0.19"',
	},
];

export const globalDiscountField: INodeProperties = {
	displayName: 'Discount',
	name: 'discount',
	type: 'fixedCollection',
	placeholder: 'Add Discount',
	default: {},
	options: [{ displayName: 'Discount', name: 'values', values: discountFields }],
	description: 'A discount on the whole document',
};

/** Fields that only some countries need, such as those for Italy. */
export const otherFieldsField: INodeProperties = {
	displayName: 'Other Fields (JSON)',
	name: 'otherFields',
	type: 'json',
	default: '{}',
	description:
		'More fields in the format of the Qonto API, for example "welfare_fund" in Italy. They replace fields with the same name.',
};

/** Convert a percentage such as 19 to the decimal text of Qonto, "0.19". */
export const toRate = (percentage: number): string => String(Number((percentage / 100).toFixed(6)));

function toDiscount(type: unknown, value: unknown): IDataObject | undefined {
	if (!type || !Number(value)) return undefined;
	return { type: type as string, value: type === 'percentage' ? toRate(Number(value)) : String(value) };
}

export function parseJson(this: IExecuteFunctions, value: unknown, name: string, itemIndex: number): any {
	if (typeof value !== 'string') return value;
	return jsonParse(value, { errorMessage: `"${name}" of item ${itemIndex} is not valid JSON` });
}

/** Read the items of a document from the editor fields or from JSON. */
export function getItems(
	this: IExecuteFunctions,
	itemIndex: number,
	currency: string,
	convert: (item: IDataObject, source: IDataObject) => IDataObject = (item) => item,
): IDataObject[] {
	let items: IDataObject[];
	if (this.getNodeParameter('itemsSource', itemIndex) === 'json') {
		items = parseJson.call(this, this.getNodeParameter('itemsJson', itemIndex), 'Items (JSON)', itemIndex);
	} else {
		const { item = [] } = this.getNodeParameter('items', itemIndex) as { item?: IDataObject[] };
		items = item.map((source) =>
			convert(
				withoutEmpty({
					title: source.title,
					description: source.description,
					quantity: String(source.quantity),
					unit: source.unit,
					unit_price: { value: String(source.unitPrice), currency },
					vat_rate: toRate(Number(source.vatRate)),
					vat_exemption_reason: Number(source.vatRate) === 0 ? source.vatExemptionReason : undefined,
					discount: toDiscount(source.discountType, source.discountValue),
				}),
				source,
			),
		);
	}
	if (!Array.isArray(items) || items.length === 0) {
		throw new NodeOperationError(this.getNode(), 'Add at least one item', { itemIndex });
	}
	return items;
}

/** Convert the optional fields of a document. `dates` and `texts` map editor names to Qonto names. */
export function getDocumentFields(
	this: IExecuteFunctions,
	itemIndex: number,
	values: IDataObject,
	names: { dates?: Record<string, string>; texts?: Record<string, string> },
): IDataObject {
	const fields: IDataObject = {};
	for (const [name, target] of Object.entries(names.dates ?? {})) {
		if (values[name]) fields[target] = toCalendarDate(values[name], this.getTimezone());
	}
	for (const [name, target] of Object.entries(names.texts ?? {})) {
		fields[target] = values[name];
	}
	const discount = (values.discount as IDataObject | undefined)?.values as IDataObject | undefined;
	if (discount) fields.discount = toDiscount(discount.discountType, discount.discountValue);

	const otherFields: IDataObject = values.otherFields
		? parseJson.call(this, values.otherFields, 'Other Fields (JSON)', itemIndex)
		: {};
	stopAtDirectDebit.call(this, itemIndex, otherFields);
	return { ...withoutEmpty(fields), ...otherFields };
}

/** Add the PDF of a document to the output, if requested. */
export async function withDocumentFile(
	this: IExecuteFunctions,
	itemIndex: number,
	document: IDataObject,
): Promise<IDataObject | INodeExecutionData> {
	if (!(this.getNodeParameter('download', itemIndex) as boolean)) return document;
	if (!document.attachment_id) {
		throw new NodeOperationError(this.getNode(), 'Qonto has not created the file yet', {
			itemIndex,
			description: 'This usually takes about ten seconds after a document is created. Add a Wait node before this step.',
		});
	}
	const { attachment } = await qontoRequest.call(this, {
		endpoint: `attachments/${encodePathSegment(document.attachment_id as string)}`,
		itemIndex,
	});
	return await withDownload.call(this, itemIndex, document, {
		url: attachment.url,
		name: attachment.file_name,
		mimeType: attachment.file_content_type,
	});
}

export const sendFields: INodeProperties[] = [
	{
		displayName: 'To Email',
		name: 'sendTo',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. name@email.com',
		description: 'One or more recipients, separated by commas',
	},
	{ displayName: 'Subject', name: 'emailTitle', type: 'string', required: true, default: '' },
	{
		displayName: 'Message',
		name: 'emailBody',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
	},
	{
		displayName: 'Send Copy to Yourself',
		name: 'copyToSelf',
		type: 'boolean',
		default: true,
		description: 'Whether the Qonto user of the credential also receives the email',
	},
];

/** Send a document by email. */
export async function sendDocument(
	this: IExecuteFunctions,
	itemIndex: number,
	path: string,
	id: string,
): Promise<IDataObject> {
	const recipients = (this.getNodeParameter('sendTo', itemIndex) as string)
		.split(',')
		.map((email) => email.trim())
		.filter(Boolean);
	await qontoRequest.call(this, {
		method: 'POST',
		endpoint: `${path}/${encodePathSegment(id)}/send`,
		body: withoutEmpty({
			send_to: recipients,
			copy_to_self: this.getNodeParameter('copyToSelf', itemIndex) as boolean,
			email_title: this.getNodeParameter('emailTitle', itemIndex) as string,
			email_body: this.getNodeParameter('emailBody', itemIndex) as string,
		}),
		itemIndex,
	});
	return { success: true, id, sent_to: recipients };
}
