import { encodePathSegment, qontoRequest } from '../../../shared';
import { bankAccountField, withoutEmpty } from '../../fields';
import { outputFileField, toFileItem } from '../../files';
import { Operation } from '../../types';

export const downloadIbanCertificate: Operation = {
	name: 'Download IBAN Certificate',
	value: 'downloadIbanCertificate',
	action: 'Download the IBAN certificate of a bank account',
	description: 'Get the IBAN certificate as a PDF file',
	fields: [
		bankAccountField,
		{
			displayName: 'Language',
			name: 'locale',
			type: 'options',
			options: [
				{ name: 'Country of the Organization', value: '' },
				{ name: 'Dutch', value: 'nl' },
				{ name: 'English', value: 'en' },
				{ name: 'French', value: 'fr' },
				{ name: 'German', value: 'de' },
				{ name: 'Italian', value: 'it' },
				{ name: 'Portuguese', value: 'pt' },
				{ name: 'Spanish', value: 'es' },
			],
			default: '',
		},
		outputFileField,
	],
	async execute(itemIndex) {
		const id = this.getNodeParameter('bankAccountId', itemIndex) as string;
		const content = await qontoRequest.call(this, {
			endpoint: `bank_accounts/${encodePathSegment(id)}/iban_certificate`,
			query: withoutEmpty({ locale: this.getNodeParameter('locale', itemIndex) as string }),
			asFile: true,
			itemIndex,
		});
		return await toFileItem.call(this, itemIndex, { bank_account_id: id }, content, {
			name: 'iban-certificate.pdf',
			mimeType: 'application/pdf',
		});
	},
};
