import { IExecuteFunctions, INodeProperties } from 'n8n-workflow';

/** Fields in which the user selects an entry of Qonto from a list with a search, or enters its ID. */

const searchField =
	(displayName: string, name: string, searchListMethod: string, description: string) =>
	(overrides: Partial<INodeProperties> = {}): INodeProperties => ({
		displayName,
		name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod, searchable: true },
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 7b7a5ed6-3903-4782-889d-b4f64bd7bef9',
			},
		],
		...overrides,
	});

export const beneficiaryField = searchField(
	'Beneficiary',
	'beneficiaryId',
	'searchBeneficiaries',
	'The beneficiary, found by name or IBAN',
);

export const clientField = searchField('Client', 'clientId', 'searchClients', 'The client, found by name');

export const clientInvoiceField = searchField(
	'Client Invoice',
	'clientInvoiceId',
	'searchClientInvoices',
	'The client invoice, found by number or client',
);

export const supplierField = searchField('Supplier', 'supplierId', 'searchSuppliers', 'The supplier, found by name');

export const supplierInvoiceField = searchField(
	'Supplier Invoice',
	'supplierInvoiceId',
	'searchSupplierInvoices',
	'The supplier invoice, found by number or supplier',
);

/** The ID in a field of this kind. Version 3 of the node and expressions contain it as plain text. */
export function toId(value: unknown): string {
	const id = value && typeof value === 'object' && 'value' in value ? value.value : value;
	return String(id ?? '').trim();
}

export const readId = (context: IExecuteFunctions, name: string, itemIndex: number): string =>
	toId(context.getNodeParameter(name, itemIndex));
