import { idOperation } from '../../operations';
import { Operation, Resource } from '../../types';
import { create, validate } from './create';
import { recurringInvoiceIdField } from './fields';
import { getAll } from './getAll';
import { update } from './update';

const change = (value: string, name: string, description: string): Operation =>
	idOperation({
		name,
		value,
		action: `${name} a recurring invoice`,
		description,
		idField: recurringInvoiceIdField,
		method: 'POST',
		endpoint: (id) => `recurring_invoices/${id}/${value}`,
		key: 'recurring_invoice',
	});

export const recurringInvoice: Resource = {
	name: 'Recurring Invoice',
	value: 'recurringInvoice',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a recurring invoice',
			description: 'Get a recurring invoice with its schedule and its items',
			idField: recurringInvoiceIdField,
			endpoint: (id) => `recurring_invoices/${id}`,
			key: 'recurring_invoice',
		}),
		create,
		validate,
		update,
		change('suspend', 'Suspend', 'Create no invoices until somebody reactivates it. Skipped invoices are not created later.'),
		{
			...change('reactivate', 'Reactivate', 'Continue with the next invoice after a suspension'),
			isLockedForAgents: true,
		},
		change('cancel', 'Cancel', 'Stop all future invoices. This cannot be undone.'),
	],
};
