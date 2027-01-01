import { ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';

import { qontoRequest } from '../shared';

export async function getBankAccounts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const { organization } = await qontoRequest.call(this, {
		endpoint: 'organization',
		query: { include_external_accounts: true },
	});
	return organization.bank_accounts.map(
		({ id, name, iban, status }: { id: string; name: string; iban?: string; status?: string }) => ({
			name: status === 'closed' ? `${name} (Closed)` : name,
			value: id,
			// The last digits are enough to tell accounts with the same name apart
			description: iban ? `IBAN ending in ${iban.slice(-4)}` : undefined,
		}),
	);
}
