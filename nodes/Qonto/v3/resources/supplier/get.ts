import { encodePathSegment, qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { Operation } from '../../types';

export const supplierIdField = idField('Supplier ID', 'supplierId', 'The UUID of the supplier');

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a supplier',
	description: 'Get a supplier by its ID',
	fields: [supplierIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('supplierId', itemIndex) as string;
		const response = await qontoRequest.call(this, {
			endpoint: `suppliers/${encodePathSegment(id)}`,
			itemIndex,
		});
		return response.supplier ?? response;
	},
};
