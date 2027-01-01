import { idField } from '../../fields';
import { idOperation, pagedListOperation } from '../../operations';
import { Resource } from '../../types';
import { create } from './create';

const recurringTransferIdField = idField(
	'Recurring Transfer ID',
	'recurringTransferId',
	'The UUID of the recurring transfer',
);

export const recurringTransfer: Resource = {
	name: 'Recurring Transfer',
	value: 'recurringTransfer',
	operations: [
		pagedListOperation({
			action: 'Get many recurring transfers',
			description: 'Get the recurring transfers, with the last changed ones first',
			endpoint: 'sepa/recurring_transfers',
			key: 'recurring_transfers',
		}),
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a recurring transfer',
			description: 'Get a recurring transfer with the date of its next execution',
			idField: recurringTransferIdField,
			endpoint: (id) => `sepa/recurring_transfers/${id}`,
			key: 'recurring_transfer',
		}),
		create,
		idOperation({
			name: 'Cancel',
			value: 'cancel',
			action: 'Cancel a recurring transfer',
			description: 'Stop all further transfers. This cannot be undone.',
			needsOAuth2: true,
			idField: recurringTransferIdField,
			method: 'POST',
			endpoint: (id) => `sepa/recurring_transfers/${id}/cancel`,
		}),
	],
};
