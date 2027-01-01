import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const cancel: Operation = {
	name: 'Cancel',
	value: 'cancel',
	action: 'Cancel a client invoice',
	description: 'Mark a client invoice as canceled',
	fields: [clientInvoiceIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('clientInvoiceId', itemIndex) as string;
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `client_invoices/${encodePathSegment(id)}/mark_as_canceled`,
			itemIndex,
		});
		return invoice;
	},
};
