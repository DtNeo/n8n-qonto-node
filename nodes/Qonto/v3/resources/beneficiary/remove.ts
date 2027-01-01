import { encodePathSegment, qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { beneficiaryIdField } from './fields';

export const remove: Operation = {
	name: 'Delete',
	value: 'delete',
	action: 'Delete a beneficiary',
	description: 'Delete a beneficiary permanently',
	needsOAuth2: true,
	fields: [beneficiaryIdField],
	async execute(itemIndex) {
		const id = this.getNodeParameter('beneficiaryId', itemIndex) as string;
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `sepa/beneficiaries/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { deleted: true, id };
	},
};
