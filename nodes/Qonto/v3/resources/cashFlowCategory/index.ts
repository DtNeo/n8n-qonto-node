import { idOperation, shortListOperation } from '../../operations';
import { Resource } from '../../types';
import { assign, unassign } from './assign';
import { create, createSubcategory } from './create';
import { categoryField } from './fields';
import { update } from './update';

export const cashFlowCategory: Resource = {
	name: 'Cash Flow Category',
	value: 'cashFlowCategory',
	operations: [
		shortListOperation({
			action: 'Get many cash flow categories',
			description: 'Get the categories with their subcategories',
			endpoint: 'cash_flow_categories',
			key: 'cash_flow_categories',
		}),
		create,
		createSubcategory,
		update,
		idOperation({
			name: 'Delete',
			value: 'delete',
			action: 'Delete a cash flow category',
			description: 'Delete a category that has no transactions, together with its subcategories',
			idField: categoryField,
			method: 'DELETE',
			endpoint: (id) => `cash_flow_categories/${id}`,
		}),
		assign,
		unassign,
	],
};
