import { idOperation } from '../../operations';
import { Resource } from '../../types';
import { contractIdField } from './fields';
import { create, removeDocument, update, uploadDocument } from './save';

export const insuranceContract: Resource = {
	name: 'Insurance Contract',
	value: 'insuranceContract',
	operations: [
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get an insurance contract',
			description: 'Get a contract with its documents',
			needsOAuth2: true,
			idField: contractIdField,
			endpoint: (id) => `insurance_contracts/${id}`,
			key: 'insurance_contract',
		}),
		create,
		update,
		uploadDocument,
		removeDocument,
	],
};
