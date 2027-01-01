import { sendDocument, sendFields } from '../../documents';
import { Operation } from '../../types';
import { quoteIdField } from './fields';

export const send: Operation = {
	name: 'Send by Email',
	value: 'send',
	action: 'Send a quote by email',
	description: 'Let Qonto send the quote to your client by email',
	fields: [quoteIdField, ...sendFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('quoteId', itemIndex) as string;
		return await sendDocument.call(this, itemIndex, 'quotes', id);
	},
};
