import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { creditNoteIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a credit note',
	description: 'Get a credit note by its ID',
	fields: [creditNoteIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('creditNoteId', itemIndex) as string;
		const { credit_note: creditNote } = await qontoRequest.call(this, {
			endpoint: `credit_notes/${encodePathSegment(id)}`,
			itemIndex,
		});
		return creditNote;
	},
};
