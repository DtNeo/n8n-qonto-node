import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { transferIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a SEPA transfer',
	description: 'Get a SEPA transfer by its ID',
	fields: [transferIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('transferId', itemIndex) as string;
		const { transfer } = await qontoRequest.call(this, {
			endpoint: `sepa/transfers/${encodePathSegment(id)}`,
			itemIndex,
		});
		return transfer;
	},
};
