import { qontoRequest } from '../../../shared';
import { toList } from '../../payments';
import { Operation } from '../../types';
import { beneficiaryIdsField } from './fields';

export const trust: Operation = {
	name: 'Trust',
	value: 'trust',
	isLockedForAgents: true,
	action: 'Trust beneficiaries',
	description: 'Allow transfers to these beneficiaries without an approval in the Qonto app',
	needsOAuth2: true,
	fields: [beneficiaryIdsField],
	async execute(itemIndex) {
		const { beneficiaries } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: 'sepa/beneficiaries/trust',
			body: { ids: toList(this.getNodeParameter('beneficiaryIds', itemIndex)) },
			itemIndex,
		});
		return beneficiaries;
	},
};
