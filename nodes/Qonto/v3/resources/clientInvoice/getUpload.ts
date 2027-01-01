import { encodePathSegment, qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { Operation } from '../../types';

export const getUpload: Operation = {
	name: 'Get Uploaded File',
	value: 'getUpload',
	action: 'Get an uploaded file',
	description: 'Get the details of a file from the operation "Upload File"',
	fields: [idField('Uploaded File ID', 'uploadId', 'The ID from the operation "Upload File"')],
	async execute(itemIndex) {
		const id = this.getNodeParameter('uploadId', itemIndex) as string;
		const { data } = await qontoRequest.call(this, {
			endpoint: `client_invoices/uploads/${encodePathSegment(id)}`,
			itemIndex,
		});
		return data;
	},
};
