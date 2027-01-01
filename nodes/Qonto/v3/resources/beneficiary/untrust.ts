import { qontoRequest } from '../../../shared';
import { toList } from '../../payments';
import { Operation } from '../../types';
import { beneficiaryIdsField } from './fields';

export const untrust: Operation = {
	name: 'Untrust',
	value: 'untrust',
	action: 'Untrust beneficiaries',
	description: 'Require an approval in the Qonto app again for each transfer to these beneficiaries',
	needsOAuth2: true,
	fields: [beneficiaryIdsField],
	async execute(itemIndex) {
		const { beneficiaries } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: 'sepa/beneficiaries/untrust',
			body: { ids: toList(this.getNodeParameter('beneficiaryIds', itemIndex)) },
			itemIndex,
		});
		return beneficiaries;
	},
};
