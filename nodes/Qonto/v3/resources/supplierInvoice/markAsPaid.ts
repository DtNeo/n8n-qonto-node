import { encodePathSegment, qontoRequest, toCalendarDate } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { supplierInvoiceIdField } from './fields';

export const markAsPaid: Operation = {
	name: 'Mark as Paid',
	value: 'markAsPaid',
	action: 'Mark a supplier invoice as paid',
	description: 'Mark a supplier invoice as paid. This does not make a payment.',
	fields: [
		supplierInvoiceIdField,
		{
			displayName: 'Payment Date',
			name: 'paymentDate',
			type: 'dateTime',
			default: '',
			description: 'Qonto uses today if this is empty',
		},
	],
	async execute(itemIndex) {
		const id = readId(this, 'supplierInvoiceId', itemIndex);
		const date = this.getNodeParameter('paymentDate', itemIndex);
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `supplier_invoices/${encodePathSegment(id)}/mark_as_paid`,
			body: {
				supplier_invoice: date ? { payment_date: toCalendarDate(date, this.getTimezone()) } : {},
			},
			itemIndex,
		});
	},
};
