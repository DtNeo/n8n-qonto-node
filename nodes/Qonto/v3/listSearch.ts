import { IDataObject, ILoadOptionsFunctions, INodeListSearchItems, INodeListSearchResult } from 'n8n-workflow';

import { qontoRequest } from '../shared';

/** The lists behind the fields in `searchFields.ts`. */

interface SearchList {
	/** Request one page of the list. Qonto already applies the filter if it supports that. */
	request: (filter: string, page: number) => Parameters<typeof qontoRequest>[0];
	key: string;
	toItem: (entry: IDataObject) => INodeListSearchItems;
	/** Text that is searched in addition to the name. */
	getKeywords?: (entry: IDataObject) => unknown[];
}

const PER_PAGE = 100;

/** How many pages to read at once if the entries found so far do not fit the search. */
const MAX_PAGES = 5;

/** Ignore capital letters, accents and spaces, because IBANs are often entered with spaces. */
const normalize = (text: unknown): string =>
	String(text ?? '')
		.normalize('NFD')
		.replace(/[̀-ͯ\s]/g, '')
		.toLowerCase();

const searchList = ({ request, key, toItem, getKeywords = () => [] }: SearchList) =>
	async function (
		this: ILoadOptionsFunctions,
		filter = '',
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		const term = normalize(filter);
		const firstPage = Number(paginationToken ?? 1);
		const results: INodeListSearchItems[] = [];

		for (let page = firstPage; ; page++) {
			const response = await qontoRequest.call(this, request(filter.trim(), page));
			for (const entry of response[key] as IDataObject[]) {
				const item = toItem(entry);
				if ([item.name, ...getKeywords(entry)].some((text) => normalize(text).includes(term))) {
					results.push(item);
				}
			}
			if (page >= Number(response.meta?.total_pages ?? 0)) return { results };
			if (results.length > 0 || page - firstPage + 1 >= MAX_PAGES) {
				return { results, paginationToken: String(page + 1) };
			}
		}
	};

const join = (...parts: unknown[]): string => parts.filter(Boolean).join(' · ');

const getPersonName = ({ name, first_name: firstName, last_name: lastName }: IDataObject): string =>
	(name as string) || [firstName, lastName].filter(Boolean).join(' ');

const formatAmount = (amount: unknown): string => {
	const { value, currency } = (amount ?? {}) as IDataObject;
	return value === undefined ? '' : `${value} ${currency ?? ''}`.trim();
};

export const searchBeneficiaries = searchList({
	request: (_filter, page) => ({
		endpoint: 'sepa/beneficiaries',
		query: { page, per_page: PER_PAGE, sort_by: 'updated_at:desc' },
	}),
	key: 'beneficiaries',
	toItem: ({ id, name, iban, trusted }) => ({
		// The last digits are enough to tell beneficiaries with the same name apart
		name: join(name, iban && `…${String(iban).slice(-4)}`, trusted && 'trusted'),
		value: id as string,
	}),
	getKeywords: ({ iban }) => [iban],
});

export const searchClients = searchList({
	request: (filter, page) => ({
		endpoint: 'clients',
		query: {
			page,
			per_page: PER_PAGE,
			sort_by: 'name:asc',
			// Qonto refuses a single character
			...(filter.length > 1 && { filter: { name: filter } }),
		},
	}),
	key: 'clients',
	toItem: (client) => ({ name: getPersonName(client) || (client.id as string), value: client.id as string }),
});

export const searchSuppliers = searchList({
	request: (filter, page) => ({
		method: 'POST',
		endpoint: 'suppliers/search',
		isReadOnly: true,
		body: {
			filter: filter ? { search: filter } : {},
			sort: { field: 'name', direction: 'asc' },
			pagination: { page, per_page: PER_PAGE },
		},
	}),
	key: 'suppliers',
	toItem: ({ id, name }) => ({ name: (name ?? id) as string, value: id as string }),
});

export const searchClientInvoices = searchList({
	request: (_filter, page) => ({
		endpoint: 'client_invoices',
		query: { page, per_page: PER_PAGE, sort_by: 'created_at:desc', exclude_imported: false },
	}),
	key: 'client_invoices',
	toItem: ({ id, number, client, total_amount: amount, status }) => ({
		name: join(number || 'No number', getPersonName((client ?? {}) as IDataObject), formatAmount(amount), status),
		value: id as string,
	}),
});

export const searchSupplierInvoices = searchList({
	request: (_filter, page) => ({
		endpoint: 'supplier_invoices',
		query: { page, per_page: PER_PAGE, sort_by: 'created_at:desc' },
	}),
	key: 'supplier_invoices',
	toItem: ({ id, invoice_number: number, supplier_name: supplier, total_amount: amount, status, file_name: file }) => ({
		name: join(number || file || 'No number', supplier, formatAmount(amount), status),
		value: id as string,
	}),
});
