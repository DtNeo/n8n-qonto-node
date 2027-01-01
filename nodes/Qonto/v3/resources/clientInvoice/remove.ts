import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a client invoice',
	description: 'Delete a draft of a client invoice permanently',
	fields: [clientInvoiceIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('clientInvoiceId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `client_invoices/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
