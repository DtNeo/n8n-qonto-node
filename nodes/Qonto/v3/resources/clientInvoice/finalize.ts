import { encodePathSegment, qontoRequest } from '../../../shared';
import { isRunByAgent, stopAtDirectDebit } from '../../agents';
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
		const endpoint = `client_invoices/${encodePathSegment(id)}`;
		if (isRunByAgent(this)) {
			// Qonto collects a final invoice by direct debit if somebody added a mandate to the draft
			const { client_invoice: draft } = await qontoRequest.call(this, { endpoint, itemIndex });
			stopAtDirectDebit.call(this, itemIndex, draft.payment_methods);
		}
		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `${endpoint}/finalize`,
			itemIndex,
		});
		return invoice;
	},
};
