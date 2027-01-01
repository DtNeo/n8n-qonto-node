import { encodePathSegment, qontoRequest } from '../../../shared';
import { outputFileField, toFileItem } from '../../files';
import { Operation } from '../../types';
import { transferIdField } from './fields';

export const downloadProof: Operation = {
	name: 'Download Proof',
	value: 'downloadProof',
	action: 'Download the proof of a SEPA transfer',
	description: 'Get the PDF that confirms a completed transfer',
	needsOAuth2: true,
	fields: [transferIdField, outputFileField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transferId', itemIndex) as string;
		const content = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `sepa/transfers/${encodePathSegment(id)}/download_proof`,
			isReadOnly: true,
			asFile: true,
			itemIndex,
		});
		return await toFileItem.call(this, itemIndex, { transfer_id: id }, content, {
			name: `transfer-${id}.pdf`,
			mimeType: 'application/pdf',
		});
	},
};
