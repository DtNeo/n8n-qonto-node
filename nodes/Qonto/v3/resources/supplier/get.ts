import { encodePathSegment, qontoRequest } from '../../../shared';
import { readId, supplierField } from '../../searchFields';
import { Operation } from '../../types';

export const supplierIdField = supplierField();

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a supplier',
	description: 'Get a supplier by its ID',
	fields: [supplierIdField],
	async execute(itemIndex) {
		const id = readId(this, 'supplierId', itemIndex);
		const response = await qontoRequest.call(this, {
			endpoint: `suppliers/${encodePathSegment(id)}`,
			itemIndex,
		});
		return response.supplier ?? response;
	},
};
