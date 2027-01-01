import { encodePathSegment, qontoRequest } from '../../../shared';
import { downloadFields, withDownload } from '../../files';
import { Operation } from '../../types';
import { attachmentIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get an attachment',
	description: 'Get the details of an attachment, and the file if needed',
	fields: [attachmentIdField, ...downloadFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('attachmentId', itemIndex) as string;
		const { attachment } = await qontoRequest.call(this, {
			endpoint: `attachments/${encodePathSegment(id)}`,
			itemIndex,
		});
		return await withDownload.call(this, itemIndex, attachment, {
			url: attachment.url,
			name: attachment.file_name,
			mimeType: attachment.file_content_type,
		});
	},
};
