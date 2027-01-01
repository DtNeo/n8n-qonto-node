import { encodePathSegment, qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { downloadFields, withDownload } from '../../files';
import { Operation } from '../../types';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a statement',
	description: 'Get the details of a statement, and the PDF file if needed',
	fields: [idField('Statement ID', 'statementId', 'The UUID of the statement'), ...downloadFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('statementId', itemIndex) as string;
		const { statement } = await qontoRequest.call(this, {
			endpoint: `statements/${encodePathSegment(id)}`,
			itemIndex,
		});
		return await withDownload.call(this, itemIndex, statement, {
			url: statement.file?.file_url,
			name: statement.file?.file_name,
			mimeType: statement.file?.file_content_type,
		});
	},
};
