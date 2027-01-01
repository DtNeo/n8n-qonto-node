import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { supplierInvoiceIdField } from './fields';

export const unmarkAsPaid: Operation = {
	name: 'Unmark as Paid',
	value: 'unmarkAsPaid',
	action: 'Unmark a supplier invoice as paid',
	description: 'Undo that a supplier invoice was marked as paid',
	fields: [supplierInvoiceIdField],
	async execute(itemIndex) {
		const id = readId(this, 'supplierInvoiceId', itemIndex);
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `supplier_invoices/${encodePathSegment(id)}/unmark_as_paid`,
			itemIndex,
		});
	},
};
