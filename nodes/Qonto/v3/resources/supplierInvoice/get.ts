import { encodePathSegment, qontoRequest } from '../../../shared';
import { downloadFields, withDownload } from '../../files';
import { Operation } from '../../types';
import { supplierInvoiceIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a supplier invoice',
	description: 'Get the details of a supplier invoice, and the file if needed',
	fields: [supplierInvoiceIdField, ...downloadFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('supplierInvoiceId', itemIndex) as string;
		const { supplier_invoice: invoice } = await qontoRequest.call(this, {
			endpoint: `supplier_invoices/${encodePathSegment(id)}`,
			itemIndex,
		});
		if (!(this.getNodeParameter('download', itemIndex) as boolean)) return invoice;

		const { attachment } = await qontoRequest.call(this, {
			endpoint: `attachments/${encodePathSegment(invoice.attachment_id)}`,
			itemIndex,
		});
		return await withDownload.call(this, itemIndex, invoice, {
			url: attachment.url,
			name: attachment.file_name,
			mimeType: attachment.file_content_type,
		});
	},
};
