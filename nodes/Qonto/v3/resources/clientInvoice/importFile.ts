import { qontoRequest } from '../../../shared';
import { inputFileField, readInputFile } from '../../files';
import { Operation } from '../../types';

export const importFile: Operation = {
	name: 'Import',
	value: 'import',
	action: 'Import a client invoice from a file',
	description: 'Add an invoice that was created in another program. Qonto keeps the file unchanged.',
	fields: [
		{ ...inputFileField, description: 'The invoice file, at most 5 MB' },
		{
			displayName: 'Link to a Client',
			name: 'importClients',
			type: 'boolean',
			default: true,
			description: 'Whether Qonto links the invoice to a matching client, or creates one from the data of the invoice',
		},
	],
	async execute(itemIndex) {
		const file = (await readInputFile.call(this, itemIndex)).get('file') as File;
		const form = new FormData();
		form.append('client_invoices', file, file.name);
		form.append('import_clients', String(this.getNodeParameter('importClients', itemIndex)));
		const { client_invoices: invoices } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'client_invoices/bulk',
			body: form,
			itemIndex,
		});
		return invoices;
	},
};
