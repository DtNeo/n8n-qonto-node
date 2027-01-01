import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { toUtc } from '../shared';

export const returnAllFields: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { returnAll: [false] } },
	},
];

/** The limit for a list, or undefined if all entries are requested. */
export function getLimit(this: IExecuteFunctions, itemIndex: number): number | undefined {
	return (this.getNodeParameter('returnAll', itemIndex) as boolean)
		? undefined
		: (this.getNodeParameter('limit', itemIndex) as number);
}

export const idField = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. 7b7a5ed6-3903-4782-889d-b4f64bd7bef9',
	description,
});

export const bankAccountField: INodeProperties = {
	displayName: 'Bank Account Name or ID',
	name: 'bankAccountId',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getBankAccounts' },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
};

export const filtersField = (options: INodeProperties[]): INodeProperties => ({
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	options,
});

/** A pair of date filters, for example "Created After" and "Created Before". */
export const dateRangeFields = (label: string, name: string): INodeProperties[] => [
	{ displayName: `${label} After`, name: `${name}After`, type: 'dateTime', default: '' },
	{ displayName: `${label} Before`, name: `${name}Before`, type: 'dateTime', default: '' },
];

export const sortField = (options: Array<{ name: string; value: string }>): INodeProperties => ({
	displayName: 'Sort By',
	name: 'sortBy',
	type: 'options',
	options: options.flatMap(({ name, value }) => [
		{ name: `${name} (Newest First)`, value: `${value}:desc` },
		{ name: `${name} (Oldest First)`, value: `${value}:asc` },
	]),
	default: `${options[0].value}:desc`,
});

/**
 * Build the date parameters of a list request.
 * `{ created: 'created_at' }` turns the filter `createdAfter` into `created_at_from`.
 */
export function getDateRanges(
	this: IExecuteFunctions,
	filters: IDataObject,
	parameters: Record<string, string>,
): IDataObject {
	const query: IDataObject = {};
	for (const [name, parameter] of Object.entries(parameters)) {
		const after = filters[`${name}After`];
		const before = filters[`${name}Before`];
		if (after) query[`${parameter}_from`] = toUtc(after, this.getTimezone());
		if (before) query[`${parameter}_to`] = toUtc(before, this.getTimezone());
	}
	return query;
}

/** Remove filters that were added in the editor but left empty. */
export function withoutEmpty(values: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(values).filter(
			([, value]) =>
				value !== undefined &&
				value !== null &&
				value !== '' &&
				!(Array.isArray(value) && value.length === 0),
		),
	);
}

export const idempotencyKeyField = (subject: string): INodeProperties => ({
	displayName: 'Idempotency Key',
	name: 'idempotencyKey',
	type: 'string',
	default: '',
	placeholder: 'e.g. {{ $json.invoiceId }}',
	description: `A unique value for this ${subject}, such as an invoice ID. Qonto processes it only once if it receives the same key again within 30 minutes. If this is empty, the node creates a key that only protects against the n8n setting "Retry On Fail".`,
});

/** A list of entries that the editor loads from Qonto. */
export const choiceField = (
	displayName: string,
	name: string,
	loadOptionsMethod: string,
	overrides: Partial<INodeProperties> = {},
): INodeProperties => ({
	displayName: `${displayName} Name or ID`,
	name,
	type: 'options',
	typeOptions: { loadOptionsMethod },
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	...overrides,
});
