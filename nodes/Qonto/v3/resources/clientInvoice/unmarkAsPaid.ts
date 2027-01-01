import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const unmarkAsPaid: Operation = {
	name: 'Unmark as Paid',
	value: 'unmarkAsPaid',
	action: 'Unmark a client invoice as paid',
	description: 'Undo that a client invoice was marked as paid',
	fields: [clientInvoiceIdField],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `client_invoices/${encodePathSegment(id)}/unmark_as_paid`,
			itemIndex,
		});
		return invoice;
	},
};
