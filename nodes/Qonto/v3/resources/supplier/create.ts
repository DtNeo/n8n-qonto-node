import { IDataObject } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { detailsField, toSupplier } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a supplier',
	description: 'Create a supplier. Qonto returns the existing one if the name and IBAN are the same.',
	fields: [
		{ displayName: 'Name', name: 'supplierName', type: 'string', required: true, default: '' },
		detailsField('Additional Fields', 'Add Field'),
	],
	async execute(itemIndex) {
		const { supplier } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'suppliers',
			body: {
				supplier: {
					name: this.getNodeParameter('supplierName', itemIndex) as string,
					...toSupplier(this.getNodeParameter('details', itemIndex) as IDataObject),
				},
			},
			itemIndex,
		});
		return supplier;
	},
};
