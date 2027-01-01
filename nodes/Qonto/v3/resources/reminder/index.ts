import { idOperation } from '../../operations';
import { Resource } from '../../types';
import { reminderIdField } from './fields';
import { getAll } from './getAll';
import { create, update } from './save';

export const reminder: Resource = {
	name: 'Payment Reminder',
	value: 'reminder',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get reminder settings',
			description: 'Get the reminders of a client',
			idField: reminderIdField,
			endpoint: (id) => `reminders/${id}`,
			key: 'reminder',
		}),
		create,
		update,
		idOperation({
			name: 'Delete',
			value: 'delete',
			action: 'Delete reminder settings',
			description: 'Stop the reminders for a client and delete the settings',
			idField: reminderIdField,
			method: 'DELETE',
			endpoint: (id) => `reminders/${id}`,
		}),
	],
};
