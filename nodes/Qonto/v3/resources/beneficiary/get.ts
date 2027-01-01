import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { beneficiaryIdField } from './fields';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a beneficiary',
	description: 'Get a beneficiary by its ID',
	fields: [beneficiaryIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('beneficiaryId', itemIndex) as string;
		const { beneficiary } = await qontoRequest.call(this, {
			endpoint: `sepa/beneficiaries/${encodePathSegment(id)}`,
			itemIndex,
		});
		return beneficiary;
	},
};
