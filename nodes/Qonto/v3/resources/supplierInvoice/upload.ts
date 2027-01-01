import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { idempotencyKeyField, idField } from '../../fields';
import { inputFileField, readInputFile } from '../../files';
import { Operation } from '../../types';

export const upload: Operation = {
	name: 'Upload',
	value: 'upload',
	action: 'Upload a supplier invoice',
	description: 'Add a supplier invoice from a file. Qonto then reads its data in the background.',
	fields: [
		{
			displayName: 'Source',
			name: 'source',
			type: 'options',
			options: [
				{ name: 'File From Input', value: 'file' },
				{ name: 'Existing Attachment', value: 'attachment' },
			],
			default: 'file',
		},
		{ ...inputFileField, displayOptions: { show: { source: ['file'] } } },
		{
			...idField('Attachment ID', 'attachmentId', 'The UUID of a file that is already in Qonto'),
			displayOptions: { show: { source: ['attachment'] } },
		},
		{
			displayName: 'Match With Transactions',
			name: 'matchTransactions',
			type: 'boolean',
			default: true,
			description: 'Whether Qonto looks for the transaction that belongs to the invoice',
		},
		idempotencyKeyField('invoice'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const form = new FormData();
		if (this.getNodeParameter('source', itemIndex) === 'file') {
			const file = (await readInputFile.call(this, itemIndex)).get('file') as File;
			form.append('supplier_invoices[][file]', file, file.name);
		} else {
			form.append('supplier_invoices[][attachment_id]', this.getNodeParameter('attachmentId', itemIndex) as string);
		}
		const key = idempotencyKeys.get(itemIndex);
		form.append('supplier_invoices[][idempotency_key]', key);
		form.append('skip_attachment_matcher', String(!this.getNodeParameter('matchTransactions', itemIndex)));

		const response = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'supplier_invoices/bulk',
			body: form,
			itemIndex,
		});

		// Qonto reports success even if the invoice was rejected
		const errors = (response.errors ?? []) as IDataObject[];
		if (errors.length > 0 || !response.supplier_invoices?.length) {
			throw new NodeOperationError(
				this.getNode(),
				`Qonto: ${errors.map(({ detail, code }) => detail ?? code).join('; ') || 'The invoice was not created'}`,
				{ itemIndex },
			);
		}
		return response.supplier_invoices[0];
	},
};
