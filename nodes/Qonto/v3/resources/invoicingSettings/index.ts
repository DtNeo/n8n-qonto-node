import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { Operation, Resource } from '../../types';

const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get the invoicing settings',
	description: 'Get how Qonto creates your invoices, credit notes and quotes',
	fields: [],
	async execute(itemIndex) {
		const { settings } = await qontoRequest.call(this, { endpoint: 'settings', itemIndex });
		return settings;
	},
};

const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update the invoicing settings',
	description: 'Change the settings for all future documents, including those created in the Qonto app',
	fields: [
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{
					displayName: 'Numbering',
					name: 'numbering_mode',
					type: 'options',
					options: [
						{ name: 'Automatic', value: 'automatic', description: 'Needed for recurring invoices' },
						{
							name: 'Manual',
							value: 'manual',
							description: 'You have to enter a number for each document',
						},
					],
					default: 'automatic',
				},
				{
					displayName: 'Show Expected Payment Date',
					name: 'expected_date_enabled',
					type: 'boolean',
					default: true,
					description: 'Whether invoices contain the expected payment date',
				},
			],
		},
	],
	async execute(itemIndex) {
		const changes = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}
		const { settings } = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint: 'settings',
			body: changes,
			itemIndex,
		});
		return settings;
	},
};

const getEInvoicing: Operation = {
	name: 'Get E-Invoicing Status',
	value: 'getEInvoicing',
	action: 'Get the e-invoicing status',
	description: 'Get whether the organization can send and receive e-invoices',
	fields: [],
	async execute(itemIndex) {
		return await qontoRequest.call(this, { endpoint: 'einvoicing/settings', itemIndex });
	},
};

export const invoicingSettings: Resource = {
	name: 'Invoicing Settings',
	value: 'invoicingSettings',
	operations: [get, update, getEInvoicing],
};
