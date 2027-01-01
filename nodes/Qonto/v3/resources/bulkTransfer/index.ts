import { idField } from '../../fields';
import { idOperation, pagedListOperation } from '../../operations';
import { Resource } from '../../types';
import { create } from './create';

export const bulkTransfer: Resource = {
	name: 'Bulk Transfer',
	value: 'bulkTransfer',
	operations: [
		pagedListOperation({
			action: 'Get many bulk transfers',
			description: 'Get the bulk transfers, with the last changed ones first',
			endpoint: 'sepa/bulk_transfers',
			key: 'bulk_transfers',
		}),
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a bulk transfer',
			description: 'Get whether Qonto could create each transfer of the list',
			idField: idField('Bulk Transfer ID', 'bulkTransferId', 'The UUID of the bulk transfer'),
			endpoint: (id) => `sepa/bulk_transfers/${id}`,
			key: 'bulk_transfer',
		}),
		create,
	],
};
