import { qontoRequest } from '../../../shared';
import { Operation } from '../../types';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get the organization',
	description: 'Get the organization with its bank accounts and balances',
	fields: [
		{
			displayName: 'Include External Accounts',
			name: 'includeExternalAccounts',
			type: 'boolean',
			default: false,
			description: 'Whether to include accounts of other banks that are connected to Qonto',
		},
	],
	async execute(itemIndex) {
		const { organization } = await qontoRequest.call(this, {
			endpoint: 'organization',
			query: {
				include_external_accounts: this.getNodeParameter('includeExternalAccounts', itemIndex) as boolean,
			},
			itemIndex,
		});
		return organization;
	},
};
