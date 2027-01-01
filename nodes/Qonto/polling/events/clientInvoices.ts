import { IDataObject, INodeProperties, IPollFunctions } from 'n8n-workflow';

import { qontoRequestAll } from '../../shared';
import { PollingEvent, Range } from '../types';

const importedField: INodeProperties = {
	displayName: 'Include Imported Invoices',
	name: 'includeImported',
	type: 'boolean',
	default: false,
	description: 'Whether invoices that were created in another program also start the workflow',
};

/** Read the client invoices whose date lies in the given period. */
async function findInvoices(
	this: IPollFunctions,
	{ updatedAfter, limit }: Range,
	date: 'created_at' | 'updated_at',
): Promise<IDataObject[]> {
	return await qontoRequestAll.call(this, {
		endpoint: 'client_invoices',
		query: {
			...(updatedAfter && { filter: { [`${date}_from`]: updatedAfter } }),
			exclude_imported: !this.getNodeParameter('includeImported', false),
			// Qonto can only sort by this date
			sort_by: `created_at:${updatedAfter ? 'asc' : 'desc'}`,
		},
		limit,
	});
}

export const clientInvoiceCreated: PollingEvent = {
	name: 'New Client Invoice',
	value: 'clientInvoiceCreated',
	description: 'When a client invoice is created, including drafts',
	fields: [importedField],
	memoryInDays: 30,
	async find(range) {
		const invoices = await findInvoices.call(this, range, 'created_at');
		return invoices.map((invoice) => ({
			key: invoice.id as string,
			occurredAt: invoice.created_at as string,
			data: invoice,
		}));
	},
};

export const clientInvoiceUpdated: PollingEvent = {
	name: 'New or Updated Client Invoice',
	value: 'clientInvoiceUpdated',
	description: 'When a client invoice is created or anything about it changes, for example when it is paid',
	fields: [importedField],
	memoryInDays: 1,
	async find(range) {
		const invoices = await findInvoices.call(this, range, 'updated_at');
		return invoices.map((invoice) => ({
			key: `${invoice.id}@${invoice.updated_at}`,
			occurredAt: invoice.updated_at as string,
			data: invoice,
		}));
	},
};
