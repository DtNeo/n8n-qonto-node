import { encodePathSegment, qontoRequest } from '../../../shared';
import { outputFileField, toFileItem } from '../../files';
import { Operation } from '../../types';
import { creditNoteIdField } from './fields';

export const download: Operation = {
	name: 'Download',
	value: 'download',
	action: 'Download a credit note',
	description: 'Get the PDF file of a credit note',
	fields: [creditNoteIdField, outputFileField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('creditNoteId', itemIndex) as string;
		const content = await qontoRequest.call(this, {
			endpoint: `credit_notes/${encodePathSegment(id)}/file`,
			asFile: true,
			itemIndex,
		});
		return await toFileItem.call(this, itemIndex, { credit_note_id: id }, content, {
			name: `credit-note-${id}.pdf`,
			mimeType: 'application/pdf',
		});
	},
};
