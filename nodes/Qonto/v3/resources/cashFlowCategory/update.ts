import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { categoryField, directionField } from './fields';

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a cash flow category',
	description: 'Change a category or subcategory. Qonto does not allow this for its default categories.',
	fields: [
		categoryField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ ...directionField, description: 'Has no effect on a subcategory' },
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			],
		},
	],
	async execute(itemIndex) {
		const changes = withoutEmpty(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}
		const response = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `cash_flow_categories/${encodePathSegment(readText(this, 'categoryId', itemIndex))}`,
			body: changes,
			itemIndex,
		});
		return response.cash_flow_category ?? response.cash_flow_subcategory;
	},
};
