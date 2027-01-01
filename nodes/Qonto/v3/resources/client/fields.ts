import { IDataObject, INodeProperties } from 'n8n-workflow';

import { idField, withoutEmpty } from '../../fields';

export const clientIdField = idField('Client ID', 'clientId', 'The UUID of the client');

export const kindField: INodeProperties = {
	displayName: 'Type',
	name: 'kind',
	type: 'options',
	options: [
		{ name: 'Company', value: 'company' },
		{ name: 'Freelancer', value: 'freelancer' },
		{ name: 'Individual', value: 'individual' },
	],
	default: 'company',
};

const addressFields = (label: string, prefix: string): INodeProperties[] => [
	{ displayName: `${label} City`, name: `${prefix}City`, type: 'string', default: '' },
	{
		displayName: `${label} Country Code`,
		name: `${prefix}CountryCode`,
		type: 'string',
		default: '',
		placeholder: 'e.g. DE',
	},
	{ displayName: `${label} Postal Code`, name: `${prefix}ZipCode`, type: 'string', default: '' },
	{
		displayName: `${label} Province Code`,
		name: `${prefix}ProvinceCode`,
		type: 'string',
		default: '',
		description: 'Only needed in Italy',
	},
	{ displayName: `${label} Street`, name: `${prefix}Street`, type: 'string', default: '' },
];

export const detailsField = (displayName: string, options: INodeProperties[] = []): INodeProperties => ({
	displayName,
	name: 'details',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	options: [
		...options,
		...addressFields('Billing', 'billing'),
		{
			displayName: 'Currency',
			name: 'currency',
			type: 'string',
			default: 'EUR',
			description: 'Needed before you can create an invoice for the client',
		},
		...addressFields('Delivery', 'delivery'),
		{
			displayName: 'E-Invoicing Address (France)',
			name: 'eInvoicingAddress',
			type: 'string',
			default: '',
		},
		{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '' },
		{
			displayName: 'Extra Emails',
			name: 'extraEmails',
			type: 'string',
			default: '',
			description: 'More email addresses, separated by commas',
		},
		{
			displayName: 'Language',
			name: 'locale',
			type: 'string',
			default: 'DE',
			placeholder: 'e.g. DE',
			description: 'Language of the documents for the client. Needed before you can create an invoice.',
		},
		{ displayName: 'Phone Country Code', name: 'phoneCountryCode', type: 'string', default: '', placeholder: 'e.g. +49' },
		{ displayName: 'Phone Number', name: 'phoneNumber', type: 'string', default: '' },
		{ displayName: 'Recipient Code (Italy)', name: 'recipientCode', type: 'string', default: '' },
		{ displayName: 'Tax Number', name: 'taxNumber', type: 'string', default: '' },
		{ displayName: 'VAT Number', name: 'vatNumber', type: 'string', default: '' },
	],
});

/** Convert the fields of the editor to the structure of Qonto. Empty fields are left out. */
export function toClient(details: IDataObject): IDataObject {
	const group = (values: IDataObject) => {
		const filled = withoutEmpty(values);
		return Object.keys(filled).length > 0 ? filled : undefined;
	};
	const address = (prefix: string) =>
		group({
			street_address: details[`${prefix}Street`],
			city: details[`${prefix}City`],
			zip_code: details[`${prefix}ZipCode`],
			province_code: details[`${prefix}ProvinceCode`],
			country_code: details[`${prefix}CountryCode`],
		});
	return withoutEmpty({
		kind: details.kind,
		name: details.name,
		first_name: details.firstName,
		last_name: details.lastName,
		email: details.email,
		extra_emails: String(details.extraEmails ?? '')
			.split(',')
			.map((email) => email.trim())
			.filter(Boolean),
		phone: group({ country_code: details.phoneCountryCode, number: details.phoneNumber }),
		e_invoicing_address: details.eInvoicingAddress,
		vat_number: details.vatNumber,
		tax_identification_number: details.taxNumber,
		billing_address: address('billing'),
		delivery_address: address('delivery'),
		recipient_code: details.recipientCode,
		currency: details.currency,
		locale: details.locale,
	});
}
