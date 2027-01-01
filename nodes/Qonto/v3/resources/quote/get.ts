import { encodePathSegment, qontoRequest } from '../../../shared';
import { withDocumentFile } from '../../documents';
import { downloadFields } from '../../files';
import { Operation } from '../../types';
import { quoteIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a quote',
	description: 'Get the details of a quote, and the PDF file if needed',
	fields: [quoteIdField, ...downloadFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('quoteId', itemIndex) as string;
		const response = await qontoRequest.call(this, {
			endpoint: `quotes/${encodePathSegment(id)}`,
			itemIndex,
		});
		return await withDocumentFile.call(this, itemIndex, response.quote);
	},
};
