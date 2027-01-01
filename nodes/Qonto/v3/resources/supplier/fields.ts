import { IDataObject, INodeProperties } from 'n8n-workflow';

import { withoutEmpty } from '../../fields';

/** Details of a supplier that are all optional. */
export const detailsField = (displayName: string, placeholder: string): INodeProperties => ({
	displayName,
	name: 'details',
	type: 'collection',
	placeholder,
	default: {},
	options: [
		{ displayName: 'City', name: 'city', type: 'string', default: '' },
		{
			displayName: 'Country Code',
			name: 'countryCode',
			type: 'string',
			default: '',
			placeholder: 'e.g. DE',
			description: 'Two-letter code of the country. Qonto derives it from the VAT number or the IBAN if it is empty.',
		},
		{ displayName: 'Currency', name: 'currency', type: 'string', default: 'EUR' },
		{
			displayName: 'Default VAT Rate (%)',
			name: 'defaultVatRate',
			type: 'number',
			default: 19,
			description: 'The VAT rate for the invoices of this supplier',
		},
		{
			displayName: 'E-Invoicing Recipient Code',
			name: 'recipientCode',
			type: 'string',
			default: '',
			description: 'The code used to route e-invoices, for example the SDI code in Italy',
		},
		{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '' },
		{ displayName: 'IBAN', name: 'iban', type: 'string', default: '' },
		{ displayName: 'Phone Number', name: 'phoneNumber', type: 'string', default: '' },
		{ displayName: 'Postal Code', name: 'zipCode', type: 'string', default: '' },
		{ displayName: 'Province Code', name: 'provinceCode', type: 'string', default: '' },
		{ displayName: 'Street Address', name: 'streetAddress', type: 'string', default: '' },
		{ displayName: 'Tax Number', name: 'tinNumber', type: 'string', default: '' },
		{ displayName: 'VAT Number', name: 'vatNumber', type: 'string', default: '' },
	],
});

/** Convert the fields of the editor to the structure of Qonto. Empty fields are left out. */
export function toSupplier(details: IDataObject): IDataObject {
	const group = (values: IDataObject) => {
		const filled = withoutEmpty(values);
		return Object.keys(filled).length > 0 ? filled : undefined;
	};
	return withoutEmpty({
		currency: details.currency,
		default_vat_rate: details.defaultVatRate,
		tax_identifiers: group({ vat_number: details.vatNumber, tin_number: details.tinNumber }),
		address: group({
			street_address: details.streetAddress,
			zip_code: details.zipCode,
			province_code: details.provinceCode,
			city: details.city,
			country_code: details.countryCode,
		}),
		contact_info: group({ email: details.email, phone_number: details.phoneNumber }),
		e_invoicing: group({ recipient_code: details.recipientCode }),
		payment_details: group({ iban: String(details.iban ?? '').replace(/\s/g, '') }),
	});
}
