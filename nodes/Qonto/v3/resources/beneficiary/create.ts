import { IDataObject } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { idempotencyKeyField, withoutEmpty } from '../../fields';
import { toIban } from '../../payments';
import { Operation } from '../../types';
import { activityTagField, emailField } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a beneficiary',
	description: 'Add a beneficiary that is not trusted yet',
	needsOAuth2: true,
	fields: [
		{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
		{ displayName: 'IBAN', name: 'iban', type: 'string', required: true, default: '' },
		idempotencyKeyField('beneficiary'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ displayName: 'BIC', name: 'bic', type: 'string', default: '' },
				activityTagField,
				emailField,
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const { beneficiary } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'sepa/beneficiaries',
			body: {
				beneficiary: {
					name: this.getNodeParameter('name', itemIndex) as string,
					iban: toIban(this.getNodeParameter('iban', itemIndex)),
					...withoutEmpty(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
				},
			},
			idempotencyKey: idempotencyKeys.get(itemIndex),
			itemIndex,
		});
		return beneficiary;
	},
};
