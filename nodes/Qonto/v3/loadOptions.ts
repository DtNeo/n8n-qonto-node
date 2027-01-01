import { ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';

import { qontoRequest, qontoRequestAll } from '../shared';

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

/** Categories and their subcategories. Qonto only accepts a category without subcategories for transactions. */
export async function getCashFlowCategories(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const { cash_flow_categories: categories } = await qontoRequest.call(this, {
		endpoint: 'cash_flow_categories',
	});
	return categories.flatMap(
		({ id, name, subcategories }: { id: string; name: string; subcategories?: Array<{ id: string; name: string }> }) => [
			{ name, value: id },
			...(subcategories ?? []).map((entry) => ({ name: `${name} / ${entry.name}`, value: entry.id })),
		],
	);
}

export async function getCashFlowScenarios(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const { cash_flow_scenarios: scenarios } = await qontoRequest.call(this, {
		endpoint: 'cash_flow_scenarios',
	});
	return scenarios.map(({ id, name }: { id: string; name: string }) => ({ name, value: id }));
}

export async function getTeams(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const teams = await qontoRequestAll.call(this, { endpoint: 'teams' });
	return teams.map(({ id, name }) => ({ name: name as string, value: id as string }));
}

export async function getMembers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const members = await qontoRequestAll.call(this, { endpoint: 'memberships' });
	return members.map(({ id, first_name: firstName, last_name: lastName }) => ({
		name: [firstName, lastName].filter(Boolean).join(' ') || (id as string),
		value: id as string,
	}));
}
