import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const sendByEInvoice: Operation = {
	name: 'Send as E-Invoice',
	value: 'sendByEInvoice',
	action: 'Send a client invoice as an e-invoice',
	description: 'Let Qonto send the invoice through the e-invoicing network',
	fields: [clientInvoiceIdField],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `client_invoices/${encodePathSegment(id)}/send_by_einvoice`,
			itemIndex,
		});
		return { success: true, id };
	},
};
