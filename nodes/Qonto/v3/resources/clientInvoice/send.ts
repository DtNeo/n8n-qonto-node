import { sendDocument, sendFields } from '../../documents';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const send: Operation = {
	name: 'Send by Email',
	value: 'send',
	action: 'Send a client invoice by email',
	description: 'Let Qonto send the client invoice to your client by email',
	fields: [clientInvoiceIdField, ...sendFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('clientInvoiceId', itemIndex) as string;
		return await sendDocument.call(this, itemIndex, 'client_invoices', id);
	},
};
