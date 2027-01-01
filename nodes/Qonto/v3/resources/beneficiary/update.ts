import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { withoutEmpty } from '../../fields';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { activityTagField, beneficiaryIdField, emailField } from './fields';

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a beneficiary',
	description: 'Change the name, email or category of a beneficiary',
	needsOAuth2: true,
	fields: [
		beneficiaryIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				activityTagField,
				emailField,
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			],
		},
	],
	async execute(itemIndex) {
		const id = readId(this, 'beneficiaryId', itemIndex);
		const endpoint = `sepa/beneficiaries/${encodePathSegment(id)}`;
		const changes = withoutEmpty(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}

		// Qonto requires the name, even if it stays the same
		if (!changes.name) {
			const { beneficiary: current } = await qontoRequest.call(this, { endpoint, itemIndex });
			changes.name = current.name;
		}

		const { beneficiary } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint,
			body: { beneficiary: changes },
			itemIndex,
		});
		return beneficiary;
	},
};
