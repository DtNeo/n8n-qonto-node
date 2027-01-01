import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const finalize: Operation = {
	name: 'Finalize',
	value: 'finalize',
	action: 'Finalize a client invoice',
	description: 'Turn a draft into a final invoice, which can no longer be changed',
	fields: [clientInvoiceIdField],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `client_invoices/${encodePathSegment(id)}/finalize`,
			itemIndex,
		});
		return invoice;
	},
};
