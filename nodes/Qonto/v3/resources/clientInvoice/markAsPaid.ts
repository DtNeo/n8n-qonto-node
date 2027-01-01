import { encodePathSegment, qontoRequest, toCalendarDate } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const markAsPaid: Operation = {
	name: 'Mark as Paid',
	value: 'markAsPaid',
	action: 'Mark a client invoice as paid',
	description: 'Mark a client invoice as paid',
	fields: [
		clientInvoiceIdField,
		{
			displayName: 'Payment Date',
			name: 'paymentDate',
			type: 'dateTime',
			default: '',
			description: 'Qonto uses today if this is empty. The date cannot be in the future.',
		},
	],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		const date = this.getNodeParameter('paymentDate', itemIndex);
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `client_invoices/${encodePathSegment(id)}/mark_as_paid`,
			body: date ? { paid_at: toCalendarDate(date, this.getTimezone()) } : {},
			itemIndex,
		});
		return invoice;
	},
};
