import { sendDocument, sendFields } from '../../documents';
import { Operation } from '../../types';
import { creditNoteIdField } from './fields';

export const send: Operation = {
	name: 'Send by Email',
	value: 'send',
	action: 'Send a credit note by email',
	description: 'Let Qonto send the credit note to your client by email',
	fields: [creditNoteIdField, ...sendFields],
	async execute(itemIndex) {
		const id = this.getNodeParameter('creditNoteId', itemIndex) as string;
		return await sendDocument.call(this, itemIndex, 'credit_notes', id);
	},
};
