import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { idempotencyKeyField, idField } from '../../fields';
import { inputFileField, readInputFile } from '../../files';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { contractIdField, detailFields, nameField, toContract } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create an insurance contract',
	description: 'Add an existing contract to Qonto. This does not buy an insurance.',
	needsOAuth2: true,
	fields: [
		{ ...nameField, required: true },
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: detailFields,
		},
	],
	async execute(itemIndex) {
		const { insurance_contract: contract } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'insurance_contracts',
			body: {
				insurance_contract: {
					name: readText(this, 'name', itemIndex),
					...toContract.call(this, this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
				},
			},
			itemIndex,
		});
		return contract;
	},
};

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update an insurance contract',
	description: 'Change some details of a contract',
	needsOAuth2: true,
	fields: [
		contractIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [...detailFields.slice(0, 3), nameField, ...detailFields.slice(3)],
		},
	],
	async execute(itemIndex) {
		const changes = toContract.call(this, this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}
		const { insurance_contract: contract } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `insurance_contracts/${encodePathSegment(readText(this, 'insuranceContractId', itemIndex))}`,
			body: { insurance_contract: changes },
			itemIndex,
		});
		return contract;
	},
};

export const uploadDocument: Operation = {
	name: 'Upload Document',
	value: 'uploadDocument',
	action: 'Upload a document to an insurance contract',
	description: 'Add a PDF file to a contract',
	needsOAuth2: true,
	fields: [
		contractIdField,
		{ ...inputFileField, description: 'Qonto only accepts PDF files here' },
		{
			displayName: 'Document Type',
			name: 'documentType',
			type: 'string',
			required: true,
			default: 'contract',
			placeholder: 'e.g. statement',
		},
		idempotencyKeyField('document'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const id = encodePathSegment(readText(this, 'insuranceContractId', itemIndex));
		const form = await readInputFile.call(this, itemIndex);
		form.append('name', (form.get('file') as File).name);
		form.append('type', readText(this, 'documentType', itemIndex));
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `insurance_contracts/${id}/attachments`,
			body: form,
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
	},
};

export const removeDocument: Operation = {
	name: 'Delete Document',
	value: 'deleteDocument',
	action: 'Delete a document of an insurance contract',
	description: 'Remove a file from a contract',
	needsOAuth2: true,
	fields: [contractIdField, idField('Document ID', 'documentId', 'The UUID of the document')],
	async execute(itemIndex) {
		const contractId = readText(this, 'insuranceContractId', itemIndex);
		const documentId = readText(this, 'documentId', itemIndex);
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `insurance_contracts/${encodePathSegment(contractId)}/attachments/${encodePathSegment(documentId)}`,
			itemIndex,
		});
		return { deleted: true, id: documentId, insurance_contract_id: contractId };
	},
};
