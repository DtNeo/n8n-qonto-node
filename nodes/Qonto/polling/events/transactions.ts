import { IDataObject, INodeProperties, IPollFunctions } from 'n8n-workflow';

import { qontoRequestAll } from '../../shared';
import { Occurrence, PollingEvent, Range } from '../types';

const ALL_STATUSES = ['completed', 'declined', 'pending', 'reversed'];

const bankAccountsField: INodeProperties = {
	displayName: 'Bank Account Names or IDs',
	name: 'bankAccountIds',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getBankAccounts' },
	default: [],
	description:
		'All active accounts are used if none is selected. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const sideField: INodeProperties = {
	displayName: 'Side',
	name: 'side',
	type: 'options',
	options: [
		{ name: 'All', value: '' },
		{ name: 'Incoming (Credit)', value: 'credit' },
		{ name: 'Outgoing (Debit)', value: 'debit' },
	],
	default: '',
};

const statusesField: INodeProperties = {
	displayName: 'Statuses',
	name: 'statuses',
	type: 'multiOptions',
	options: [
		{ name: 'Completed', value: 'completed' },
		{ name: 'Declined', value: 'declined' },
		{ name: 'Pending', value: 'pending' },
		{ name: 'Reversed', value: 'reversed' },
	],
	required: true,
	default: ['completed'],
	description:
		'Only transactions with one of these statuses start the workflow. A card payment is usually pending for some days before it is completed.',
};

const includesField: INodeProperties = {
	displayName: 'Include',
	name: 'includes',
	type: 'multiOptions',
	options: [
		{ name: 'Attachments', value: 'attachments' },
		{ name: 'Labels', value: 'labels' },
		{ name: 'VAT Details', value: 'vat_details' },
	],
	default: [],
	description:
		'Details to add to each transaction. Attachments contain a download link that expires after 30 minutes.',
};

/** Read the transactions of the selected accounts that were changed in the given period. */
async function findTransactions(
	this: IPollFunctions,
	{ updatedAfter, limit }: Range,
	query: IDataObject,
): Promise<IDataObject[]> {
	let accountIds = this.getNodeParameter('bankAccountIds', []) as string[];
	if (accountIds.length === 0) {
		const accounts = await qontoRequestAll.call(this, { endpoint: 'bank_accounts' });
		accountIds = accounts.filter(({ status }) => status === 'active').map(({ id }) => id as string);
	}

	const side = this.getNodeParameter('side', '') as string;
	const transactions: IDataObject[] = [];
	for (const accountId of accountIds) {
		transactions.push(
			...(await qontoRequestAll.call(this, {
				endpoint: 'transactions',
				query: {
					bank_account_id: accountId,
					sort_by: updatedAfter ? 'updated_at:asc' : 'updated_at:desc',
					...(updatedAfter && { updated_at_from: updatedAfter }),
					...(side && { side }),
					...query,
				},
				limit,
			})),
		);
	}
	return transactions;
}

const findByStatus = async function (this: IPollFunctions, range: Range) {
	return await findTransactions.call(this, range, {
		status: this.getNodeParameter('statuses') as string[],
		includes: this.getNodeParameter('includes', []) as string[],
	});
};

const latest = (...dates: unknown[]): string =>
	dates.filter((date): date is string => typeof date === 'string').sort((a, b) => Date.parse(b) - Date.parse(a))[0];

export const transactionCreated: PollingEvent = {
	name: 'New Transaction',
	value: 'transactionCreated',
	description: 'When a transaction appears for the first time with one of the selected statuses',
	fields: [bankAccountsField, sideField, statusesField, includesField],
	memoryInDays: 30,
	async find(range) {
		const transactions = await findByStatus.call(this, range);
		return transactions.map(
			(transaction): Occurrence => ({
				key: transaction.id as string,
				// A card payment is created some days before it is settled
				occurredAt: latest(transaction.created_at, transaction.emitted_at, transaction.settled_at),
				data: transaction,
			}),
		);
	},
};

export const transactionUpdated: PollingEvent = {
	name: 'New or Updated Transaction',
	value: 'transactionUpdated',
	description: 'When a transaction is created or anything about it changes, such as its note or status',
	fields: [bankAccountsField, sideField, statusesField, includesField],
	memoryInDays: 1,
	async find(range) {
		const transactions = await findByStatus.call(this, range);
		return transactions.map(
			(transaction): Occurrence => ({
				key: `${transaction.id}@${transaction.updated_at}`,
				occurredAt: transaction.updated_at as string,
				data: transaction,
			}),
		);
	},
};

export const attachmentAdded: PollingEvent = {
	name: 'New Attachment on a Transaction',
	value: 'attachmentAdded',
	description: 'When a receipt or another file is added to a transaction',
	fields: [bankAccountsField, sideField],
	memoryInDays: 30,
	async find(range) {
		const transactions = await findTransactions.call(this, range, {
			status: ALL_STATUSES,
			includes: ['attachments'],
			with_attachments: true,
		});
		return transactions.flatMap(({ attachments, ...transaction }) =>
			((attachments ?? []) as IDataObject[]).map(
				(attachment): Occurrence => ({
					key: `${transaction.id}/${attachment.id}`,
					occurredAt: attachment.created_at as string,
					data: { ...attachment, transaction },
				}),
			),
		);
	},
};
