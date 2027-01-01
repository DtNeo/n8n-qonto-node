import { encodePathSegment, qontoRequest } from '../../../shared';
import { withDocumentFile } from '../../documents';
import { downloadFields } from '../../files';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a client invoice',
	description: 'Get the details of a client invoice, and the PDF file if needed',
	fields: [clientInvoiceIdField, ...downloadFields],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		const response = await qontoRequest.call(this, {
			endpoint: `client_invoices/${encodePathSegment(id)}`,
			itemIndex,
		});
		return await withDocumentFile.call(this, itemIndex, response.client_invoice);
	},
};
