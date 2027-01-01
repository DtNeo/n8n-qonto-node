import { IDataObject, IExecuteFunctions, INodeProperties, NodeApiError, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest, qontoRequestAll, toCalendarDate } from '../shared';
import { toIban } from './payments';
import { isSameReference } from './references';

/**
 * Protection against sending the same money twice. Qonto remembers an idempotency key for only 30
 * minutes, so the node looks for an earlier transfer with the same payee, amount and reference.
 * If it cannot look, it does not send.
 */

const DAY = 24 * 60 * 60 * 1000;

const modeField: INodeProperties = {
	displayName: 'If the Transfer Already Exists',
	name: 'duplicateCheck',
	type: 'options',
	options: [
		{
			name: 'Do Not Send, Return the Earlier One',
			value: 'skip',
			description: 'The output then contains "duplicate": true',
		},
		{ name: 'Do Not Send, Stop With an Error', value: 'error' },
		{
			name: 'Send Anyway',
			value: 'off',
			description: 'The node does not look for an earlier transfer',
		},
	],
	default: 'skip',
	description:
		'The node looks for a transfer with the same payee, amount and reference before it sends anything. If it cannot check this, it sends nothing.',
};

export const duplicateFields: INodeProperties[] = [
	modeField,
	{
		displayName: 'Look Back (Days)',
		name: 'duplicateDays',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 365 },
		default: 14,
		displayOptions: { show: { duplicateCheck: ['skip', 'error'] } },
		description:
			'How old an earlier transfer can be. If you regularly send the same amount with the same reference, choose fewer days than lie between two transfers.',
	},
];

/** For standing orders, which count for as long as they run. */
export const runningDuplicateField: INodeProperties = {
	...modeField,
	description:
		'The node looks for a running recurring transfer with the same payee, amount, reference and frequency before it creates one. If it cannot check this, it creates nothing.',
};

/** What makes two transfers the same. */
export interface Payment {
	iban: string;
	/** ID of the beneficiary, if it is known. */
	beneficiaryId?: string;
	amount: string;
	reference: string;
}

export const toCents = (amount: unknown): number => Math.round(Number(amount) * 100);

const getCents = (entry: IDataObject): number => Number(entry.amount_cents ?? toCents(entry.amount));

const isSameText = (entry: IDataObject, { amount, reference }: Payment): boolean =>
	getCents(entry) === toCents(amount) && isSameReference(reference, entry.reference);

export const isSamePayment = (a: Payment, b: Payment): boolean =>
	toIban(a.iban) === toIban(b.iban) &&
	toCents(a.amount) === toCents(b.amount) &&
	isSameReference(a.reference, b.reference);

const UNKNOWN_RESULT =
	'An item before this one sent the same transfer, and Qonto did not confirm whether it was carried out. Look for it in the Qonto app';

/** What this execution has sent. Qonto may not list a transfer yet that was made a moment ago. */
export class SentPayments {
	/** A payment without a result was sent, but Qonto did not say what became of it. */
	private entries: Array<{ kind: string; payment: Payment; result?: IDataObject }> = [];
	/** Bulk transfers whose content is known, because this execution has sent them. */
	readonly bulkTransferIds = new Set<string>();

	private find = (kind: string, payment: Payment) =>
		this.entries.find((entry) => entry.kind === kind && isSamePayment(entry.payment, payment));

	has = (kind: string, payment: Payment): boolean => this.find(kind, payment) !== undefined;

	get(kind: string, payment: Payment): IDataObject {
		const result = this.find(kind, payment)?.result;
		if (!result) throw new Error(UNKNOWN_RESULT);
		return result;
	}

	/** Send payments and remember them, unless Qonto clearly refused them. */
	async record<T extends IDataObject>(kind: string, payments: Payment[], send: () => Promise<T>): Promise<T> {
		const added = payments.map((payment) => ({ kind, payment, result: undefined as IDataObject | undefined }));
		this.entries.push(...added);
		try {
			const result = await send();
			for (const entry of added) entry.result = result;
			return result;
		} catch (error) {
			if (isRefusal(error)) this.entries = this.entries.filter((entry) => !added.some((other) => other === entry));
			throw error;
		}
	}
}

/** After a timeout or a server error, the money may have been sent nevertheless. */
function isRefusal(error: unknown): boolean {
	if (!(error instanceof NodeApiError)) return error instanceof NodeOperationError;
	const status = Number(error.httpCode);
	return status >= 400 && status < 500 && status !== 408;
}

export const getDuplicateMode = (context: IExecuteFunctions, itemIndex: number): string =>
	context.getNodeParameter('duplicateCheck', itemIndex) as string;

/** Look for an earlier payment. Any problem on the way means that nothing may be sent. */
export async function search(
	this: IExecuteFunctions,
	itemIndex: number,
	find: () => Promise<IDataObject | undefined>,
): Promise<IDataObject | undefined> {
	try {
		return await find();
	} catch (error) {
		const reason = [error.message, error.description].filter(Boolean).join('. ');
		throw new NodeOperationError(
			this.getNode(),
			'Nothing was sent, because the node could not check whether this transfer already exists',
			{ itemIndex, description: reason },
		);
	}
}

export function stopAtDuplicate(this: IExecuteFunctions, itemIndex: number, earlier: IDataObject): never {
	const date = String(earlier.created_at ?? '').slice(0, 10);
	throw new NodeOperationError(
		this.getNode(),
		`A transfer with the same payee, amount and reference already exists${date ? ` from ${date}` : ''}`,
		{
			itemIndex,
			description: `Nothing was sent. ${earlier.id ? `The ID of the earlier transfer is ${earlier.id}. ` : ''}If you want to send the money again, change the reference or select "Send Anyway".`,
		},
	);
}

interface SendOnce<T> {
	/** Separates payments that do not replace each other, such as single and recurring transfers. */
	kind: string;
	payment: Payment;
	sent: SentPayments;
	find: () => Promise<IDataObject | undefined>;
	/** Checks that take place if there is no earlier payment. They move no money. */
	prepare: () => Promise<T>;
	send: (prepared: T) => Promise<IDataObject>;
}

/** Send one payment, unless the same one was sent before. */
export async function sendOnce<T>(
	context: IExecuteFunctions,
	itemIndex: number,
	{ kind, payment, sent, find, prepare, send }: SendOnce<T>,
): Promise<IDataObject> {
	const mode = getDuplicateMode(context, itemIndex);
	if (mode !== 'off') {
		const earlier = await search.call(context, itemIndex, async () =>
			sent.has(kind, payment) ? sent.get(kind, payment) : await find(),
		);
		if (earlier) {
			if (mode === 'error') stopAtDuplicate.call(context, itemIndex, earlier);
			return { ...earlier, duplicate: true };
		}
	}
	const prepared = await prepare();
	const result = await sent.record(kind, [payment], async () => await send(prepared));
	return mode === 'off' ? result : { ...result, duplicate: false };
}

/** Start of the search as a date of the calendar, with one day more because of time zones. */
function getFirstDay(this: IExecuteFunctions, itemIndex: number): string {
	const days = this.getNodeParameter('duplicateDays', itemIndex) as number;
	if (!(days >= 1)) throw new Error(`"${days}" is not a valid number of days to look back`);
	return toCalendarDate(new Date(Date.now() - (days + 1) * DAY), this.getTimezone());
}

/** A status that is not known yet counts as sent. */
const isFailed = ({ status }: IDataObject): boolean =>
	['canceled', 'declined', 'reversed'].includes(status as string);

interface SepaTransfers {
	transfers: IDataObject[];
	/** Bulk transfers that the account shows as one transaction. */
	bulkTransfers: IDataObject[];
	/** IBANs of the beneficiaries that were needed so far. */
	ibans: Map<string, string>;
}

/** The SEPA transfers of the last days and all that are scheduled, without those that failed. */
export async function listSepaTransfers(
	this: IExecuteFunctions,
	itemIndex: number,
	sent: SentPayments,
): Promise<SepaTransfers> {
	const firstDay = getFirstDay.call(this, itemIndex);
	// Qonto creates the transfers of a bulk transfer in the background. Until then, nobody can see them.
	const { bulk_transfers: jobs } = await qontoRequest.call(this, {
		endpoint: 'sepa/bulk_transfers',
		query: { page: 1, per_page: 20 },
		itemIndex,
	});
	const running = (jobs as IDataObject[]).find(
		({ id, pending_count: pending, created_at: createdAt }) =>
			Number(pending) > 0 &&
			!sent.bulkTransferIds.has(id as string) &&
			Date.now() - Date.parse(createdAt as string) < DAY,
	);
	if (running) {
		throw new Error(
			`Qonto is still creating the transfers of the bulk transfer ${running.id}. Try again in a few minutes`,
		);
	}

	const bulkTransfers = new Map<string, IDataObject>();
	const hidden: IDataObject[] = [];
	const transfers = await qontoRequestAll.call(this, {
		endpoint: 'sepa/transfers',
		key: 'transfers',
		// Every transfer has this date, also one that is sent at once
		query: { scheduled_date_from: firstDay, sort_by: 'scheduled_date:desc' },
		itemIndex,
		onPage: ({ multi_transfers: groups = [] }) => {
			for (const group of groups as IDataObject[]) {
				bulkTransfers.set(group.id as string, group);
				hidden.push(...((group.transfers as IDataObject[]) ?? []));
			}
		},
	});
	return {
		transfers: [...transfers, ...hidden].filter((transfer) => !isFailed(transfer)),
		bulkTransfers: [...bulkTransfers.values()].filter((transfer) => !isFailed(transfer)),
		ibans: new Map(),
	};
}

/** Find the same transfer in the list. The list has no IBANs, so read the beneficiary if all else fits. */
export async function findSepaTransfer(
	this: IExecuteFunctions,
	itemIndex: number,
	{ transfers, ibans }: SepaTransfers,
	payment: Payment,
): Promise<IDataObject | undefined> {
	for (const transfer of transfers) {
		if (!isSameText(transfer, payment)) continue;
		const id = transfer.beneficiary_id as string;
		if (id === payment.beneficiaryId) return transfer;
		if (!ibans.has(id)) {
			const { beneficiary } = await qontoRequest.call(this, {
				endpoint: `sepa/beneficiaries/${encodePathSegment(id)}`,
				itemIndex,
			});
			ibans.set(id, toIban(beneficiary.iban));
		}
		if (ibans.get(id) === toIban(payment.iban)) return transfer;
	}
	return undefined;
}

/** Find a recurring transfer that is still running. */
export async function findRecurringTransfer(
	this: IExecuteFunctions,
	itemIndex: number,
	payment: Payment,
	frequency: string,
): Promise<IDataObject | undefined> {
	const transfers = await qontoRequestAll.call(this, {
		endpoint: 'sepa/recurring_transfers',
		key: 'recurring_transfers',
		itemIndex,
	});
	// Qonto removes the next date if a recurring transfer was canceled or has ended
	const running = transfers.filter(
		(transfer) => transfer.next_execution_date && transfer.frequency === frequency && !isFailed(transfer),
	);
	return await findSepaTransfer.call(
		this,
		itemIndex,
		{ transfers: running, bulkTransfers: [], ibans: new Map() },
		payment,
	);
}

/** Find an internal transfer. Qonto has no list of them, so look at the transactions of the account. */
export async function findInternalTransfer(
	this: IExecuteFunctions,
	itemIndex: number,
	payment: Payment,
	debitIban: string,
): Promise<IDataObject | undefined> {
	const transactions = await qontoRequestAll.call(this, {
		endpoint: 'transactions',
		query: {
			iban: debitIban,
			side: 'debit',
			status: ['pending', 'completed'],
			created_at_from: `${getFirstDay.call(this, itemIndex)}T00:00:00.000Z`,
			sort_by: 'created_at:desc',
		},
		itemIndex,
	});
	return transactions.find((transaction) => {
		if (!isSameText(transaction, payment)) return false;
		const payee = (transaction.transfer as IDataObject | undefined)?.counterparty_account_number;
		// Without the account of the payee, everything that is known fits
		return !payee || toIban(payee) === toIban(payment.iban);
	});
}

interface InternationalAmount {
	side: 'source' | 'target';
	currency: string;
	targetCurrency: string;
}

/**
 * Find an international transfer. Only the side that the user entered is compared, because the
 * exchange rate changes the other one.
 */
export async function findInternationalTransfer(
	this: IExecuteFunctions,
	itemIndex: number,
	payment: Payment,
	{ side, currency, targetCurrency }: InternationalAmount,
): Promise<IDataObject | undefined> {
	const since = `${getFirstDay.call(this, itemIndex)}T00:00:00.000Z`;
	const transfers = await qontoRequestAll.call(this, {
		endpoint: 'international/transfers',
		key: 'transfers',
		query: { updated_at_from: since },
		itemIndex,
	});
	const candidates = transfers.filter((transfer) => {
		const amount = transfer[`${side}_amount`] as IDataObject;
		return (
			!isFailed(transfer) &&
			!(Date.parse(transfer.created_at as string) < Date.parse(since)) &&
			amount.currency === currency &&
			(transfer.target_amount as IDataObject).currency === targetCurrency &&
			toCents(amount.value) === toCents(payment.amount) &&
			isSameReference(payment.reference, transfer.reference)
		);
	});
	const sameBeneficiary = candidates.find(({ beneficiary_id: id }) => id === payment.beneficiaryId);
	if (sameBeneficiary || candidates.length === 0) return sameBeneficiary;

	// Another beneficiary can have the same account
	const beneficiaries = await qontoRequestAll.call(this, {
		endpoint: 'international/beneficiaries',
		key: 'beneficiaries',
		query: { currency: targetCurrency },
		itemIndex,
	});
	const getAccount = (id: unknown): string => {
		const beneficiary = beneficiaries.find((entry) => entry.id === id);
		if (!beneficiary) {
			throw new Error(`There is a transfer with the same amount and reference, but not its beneficiary ${id}`);
		}
		return toIban(beneficiary.account_identifier);
	};
	const account = getAccount(payment.beneficiaryId);
	return candidates.find(({ beneficiary_id: id }) => getAccount(id) === account);
}

/** Results of a collection after which the client has paid nothing. */
const FAILED_COLLECTION = ['canceled', 'declined', 'refunded', 'rejected', 'returned'];

interface DirectDebit {
	clientId: string;
	mandateId?: string;
	frequency: string;
}

/** Find a direct debit of the same client. One that failed does not count, so that it can be repeated. */
export async function findDirectDebit(
	this: IExecuteFunctions,
	itemIndex: number,
	payment: Payment,
	{ clientId, mandateId, frequency }: DirectDebit,
): Promise<IDataObject | undefined> {
	const firstDay = getFirstDay.call(this, itemIndex);
	// A direct debit only contains its mandate, and a client can have more than one
	const mandates = await qontoRequestAll.call(this, {
		endpoint: 'sepa/direct_debit_mandates',
		key: 'direct_debit_mandates',
		query: { client_id: clientId },
		itemIndex,
	});
	const mandateIds = [mandateId, ...mandates.map(({ id }) => id)];
	const directDebits = await qontoRequestAll.call(this, {
		endpoint: 'sepa/direct_debit_subscriptions',
		key: 'direct_debit_subscriptions',
		itemIndex,
	});

	for (const directDebit of directDebits) {
		const { amount, created_at: createdAt, initial_collection_date: date, status } = directDebit;
		const isRecent = [createdAt, date].some((value) => String(value ?? '').slice(0, 10) >= firstDay);
		if (
			isFailed(directDebit) ||
			(status === 'completed' && !isRecent) ||
			directDebit.schedule_type !== frequency ||
			!mandateIds.includes(directDebit.direct_debit_mandate_id as string) ||
			toCents((amount as IDataObject).value) !== toCents(payment.amount) ||
			!isSameReference(payment.reference, directDebit.reference)
		) {
			continue;
		}
		if (frequency !== 'one_off') return directDebit;

		const collections = await qontoRequestAll.call(this, {
			endpoint: 'sepa/direct_debit_collections',
			key: 'direct_debit_collections',
			query: { direct_debit_subscription_id: directDebit.id },
			itemIndex,
		});
		const hasFailed =
			collections.length > 0 &&
			collections.every((collection) => FAILED_COLLECTION.includes(collection.status as string));
		if (!hasFailed) return directDebit;
	}
	return undefined;
}
