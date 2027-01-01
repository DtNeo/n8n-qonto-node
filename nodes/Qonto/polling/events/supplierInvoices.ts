import { IDataObject, INodeProperties, IPollFunctions } from 'n8n-workflow';

import { qontoRequestAll } from '../../shared';
import { PollingEvent, Range } from '../types';

const creditNotesField: INodeProperties = {
	displayName: 'Include Credit Notes',
	name: 'includeCreditNotes',
	type: 'boolean',
	default: true,
	description: 'Whether credit notes also start the workflow',
};

/** Read the supplier invoices whose date lies in the given period. */
async function findInvoices(
	this: IPollFunctions,
	{ updatedAfter, limit }: Range,
	date: 'created_at' | 'updated_at',
): Promise<IDataObject[]> {
	return await qontoRequestAll.call(this, {
		endpoint: 'supplier_invoices',
		query: {
			filter: {
				...(updatedAfter && { [`${date}_from`]: updatedAfter }),
				...(!this.getNodeParameter('includeCreditNotes', true) && { exclude_credit_notes: true }),
			},
			sort_by: `${date}:${updatedAfter ? 'asc' : 'desc'}`,
		},
		limit,
	});
}

export const supplierInvoiceCreated: PollingEvent = {
	name: 'New Supplier Invoice',
	value: 'supplierInvoiceCreated',
	description: 'When a supplier invoice arrives. Qonto may still be reading its data at this moment.',
	fields: [creditNotesField],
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

export const supplierInvoiceUpdated: PollingEvent = {
	name: 'New or Updated Supplier Invoice',
	value: 'supplierInvoiceUpdated',
	description: 'When a supplier invoice arrives or anything about it changes, such as its data or status',
	fields: [creditNotesField],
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
