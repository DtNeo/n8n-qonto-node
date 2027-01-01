import { qontoRequest } from '../../../shared';
import { inputFileField, readInputFile } from '../../files';
import { Operation } from '../../types';

export const uploadFile: Operation = {
	name: 'Upload File',
	value: 'uploadFile',
	action: 'Upload a file for a client invoice or quote',
	description: 'Upload a PDF that you can then add to a new invoice or quote',
	fields: [{ ...inputFileField, description: 'Qonto only accepts PDF files here' }],
	async execute(itemIndex) {
		const file = (await readInputFile.call(this, itemIndex)).get('file') as File;
		const form = new FormData();
		form.append('client_invoices_upload', file, file.name);
		const { data } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'client_invoices/uploads',
			body: form,
			itemIndex,
		});
		return data;
	},
};
