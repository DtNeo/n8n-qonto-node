import { IDataObject } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';
import { detailsField, kindField, toClient } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a client',
	description: 'Create a client. Invoices also need a currency, a language and a billing address.',
	fields: [
		kindField,
		{
			displayName: 'Company Name',
			name: 'name',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { kind: ['company'] } },
		},
		{
			displayName: 'First Name',
			name: 'firstName',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { kind: ['freelancer', 'individual'] } },
		},
		{
			displayName: 'Last Name',
			name: 'lastName',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { kind: ['freelancer', 'individual'] } },
		},
		detailsField('Additional Fields'),
	],
	async execute(itemIndex) {
		const kind = this.getNodeParameter('kind', itemIndex) as string;
		const names = kind === 'company' ? ['name'] : ['firstName', 'lastName'];
		const { client } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'clients',
			body: toClient({
				...(this.getNodeParameter('details', itemIndex) as IDataObject),
				kind,
				...Object.fromEntries(names.map((name) => [name, this.getNodeParameter(name, itemIndex)])),
			} as IDataObject),
			itemIndex,
		});
		return client;
	},
};
