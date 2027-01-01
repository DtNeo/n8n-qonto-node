import { randomUUID } from 'crypto';

import { qontoRequest } from '../../../shared';
import { inputFileField, readInputFile } from '../../files';
import { Operation } from '../../types';

export const upload: Operation = {
	name: 'Upload',
	value: 'upload',
	action: 'Upload an attachment',
	description: 'Upload a file without linking it, for example to add it to a transfer later',
	fields: [inputFileField],
	async execute(itemIndex) {
		const { attachment } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'attachments',
			body: await readInputFile.call(this, itemIndex),
			idempotencyKey: randomUUID(),
			itemIndex,
		});
		return attachment;
	},
};
