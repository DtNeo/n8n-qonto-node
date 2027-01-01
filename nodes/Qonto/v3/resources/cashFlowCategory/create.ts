import { encodePathSegment, qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { Operation } from '../../types';
import { categoryField, directionField } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a cash flow category',
	description: 'Create a category',
	fields: [{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' }, directionField],
	async execute(itemIndex) {
		const { cash_flow_category: category } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cash_flow_categories',
			body: { name: readText(this, 'name', itemIndex), type: readText(this, 'type', itemIndex) },
			itemIndex,
		});
		return category;
	},
};

export const createSubcategory: Operation = {
	name: 'Create Subcategory',
	value: 'createSubcategory',
	action: 'Create a cash flow subcategory',
	description: 'Create a subcategory, which has the same direction as its category',
	fields: [
		{ ...categoryField, displayName: 'Parent Category Name or ID' },
		{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
	],
	async execute(itemIndex) {
		const id = encodePathSegment(readText(this, 'categoryId', itemIndex));
		const { cash_flow_subcategory: subcategory } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `cash_flow_categories/${id}/subcategories`,
			body: { name: readText(this, 'name', itemIndex) },
			itemIndex,
		});
		return subcategory;
	},
};
