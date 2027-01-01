import { randomUUID } from 'crypto';

import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import {
	duplicateFields,
	findSepaTransfer,
	getDuplicateMode,
	isSamePayment,
	listSepaTransfers,
	Payment,
	search,
	SentPayments,
	stopAtDuplicate,
	toCents,
} from '../../duplicates';
import { bankAccountField, idempotencyKeyField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { approvalField, describeCheck, nameCheckField } from '../../payments';
import { isSameReference } from '../../references';
import { ListedTransfer, readTransfers, toOptionalFields, transferListFields } from '../../transferList';
import { Operation } from '../../types';

/** Check the names of all payees at once and stop if one result is not allowed. */
async function checkPayees(
	this: IExecuteFunctions,
	itemIndex: number,
	transfers: ListedTransfer[],
): Promise<string> {
	const response = await qontoRequest.call(this, {
		method: 'POST',
		endpoint: 'sepa/bulk_verify_payee',
		body: {
			requests: transfers.map(({ payee }, index) => ({
				id: String(index + 1),
				beneficiary_name: payee.name,
				iban: payee.iban,
			})),
		},
		isReadOnly: true,
		itemIndex,
	});

	const accepted = this.getNodeParameter('acceptedResults', itemIndex) as string[];
	const results = new Map<string, IDataObject>(
		response.requests.map((entry: IDataObject) => [String(entry.id), entry]),
	);
	const problems = transfers.flatMap(({ payee }, index) => {
		const answer = results.get(String(index + 1))?.response as IDataObject | undefined;
		// A missing answer means that the bank could not be asked, so the name is not checked at all
		const result = String(answer?.match_result ?? 'ERROR').replace(/^MATCH_RESULT_/, '');
		if (result === 'MATCH' || accepted.includes(result)) return [];
		const matchedName = answer?.matched_name as string | undefined;
		return [`Transfer ${index + 1}: ${describeCheck({ result, matchedName, proofToken: '' }, payee.name)}`];
	});
	if (problems.length > 0) {
		throw new NodeOperationError(this.getNode(), problems.slice(0, 5).join('. '), {
			itemIndex,
			description: `No transfer of the list was sent, because ${problems.length} of ${transfers.length} names did not pass the check.`,
		});
	}
	return response.proof_token.token;
}

const toPayment = ({ payee, amount, reference }: ListedTransfer): Payment => ({
	iban: payee.iban,
	beneficiaryId: payee.target.beneficiary_id as string,
	amount,
	reference,
});

interface Selection {
	transfers: ListedTransfer[];
	/** The earlier transfers, each with its position in the list of the user. */
	duplicates: IDataObject[];
}

/** Leave out the transfers that exist already, also those that the list contains twice. */
async function withoutDuplicates(
	this: IExecuteFunctions,
	itemIndex: number,
	transfers: ListedTransfer[],
	sent: SentPayments,
	aggregateReference?: string,
): Promise<Selection> {
	const remaining: ListedTransfer[] = [];
	const duplicates: IDataObject[] = [];
	const inList: Payment[] = [];

	const earlierBulkTransfer = await search.call(this, itemIndex, async () => {
		const list = await listSepaTransfers.call(this, itemIndex, sent);
		// Qonto does not always show what such a bulk transfer contains, so compare it as a whole
		const total = transfers.reduce((sum, { amount }) => sum + toCents(amount), 0);
		const bulkTransfer = list.bulkTransfers.find(
			(entry) =>
				aggregateReference !== undefined &&
				isSameReference(aggregateReference, entry.reference) &&
				entry.transfers_count === transfers.length &&
				(Number(entry.failed_transfers_count) > 0 || entry.amount_cents === total),
		);
		if (bulkTransfer) return bulkTransfer;

		for (const [index, transfer] of transfers.entries()) {
			const payment = toPayment(transfer);
			const earlier = inList.some((other) => isSamePayment(other, payment))
				? { reference: transfer.reference, amount: transfer.amount }
				: sent.has('sepa', payment)
					? sent.get('sepa', payment)
					: await findSepaTransfer.call(this, itemIndex, list, payment);
			if (earlier) duplicates.push({ ...earlier, position: index + 1 });
			else remaining.push(transfer);
			inList.push(payment);
		}
		return undefined;
	});
	if (earlierBulkTransfer) return { transfers: [], duplicates: [earlierBulkTransfer] };
	return { transfers: remaining, duplicates };
}

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a bulk transfer',
	description:
		'Send up to 400 transfers with one approval. The node checks all names first and sends nothing if one of them is wrong.',
	needsOAuth2: true,
	fields: [
		{ ...bankAccountField, displayName: 'From Bank Account Name or ID' },
		...transferListFields,
		{
			displayName: 'Show as One Transaction',
			name: 'isAggregated',
			type: 'boolean',
			default: false,
			description: 'Whether the account shows one transaction for all transfers, for example for salaries',
		},
		{
			displayName: 'Name of the Transaction',
			name: 'aggregateReference',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { isAggregated: [true] } },
			placeholder: 'e.g. Salaries January',
		},
		...duplicateFields,
		nameCheckField,
		approvalField,
		idempotencyKeyField('bulk transfer'),
	],
	async execute(itemIndex, { idempotencyKeys, sentPayments: sent }) {
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const listed = await readTransfers.call(this, itemIndex);
		const aggregateReference = (this.getNodeParameter('isAggregated', itemIndex) as boolean)
			? readText(this, 'aggregateReference', itemIndex)
			: undefined;

		const mode = getDuplicateMode(this, itemIndex);
		const { transfers, duplicates } =
			mode === 'off'
				? { transfers: listed, duplicates: [] }
				: await withoutDuplicates.call(this, itemIndex, listed, sent, aggregateReference);
		if (mode === 'error' && duplicates.length > 0) stopAtDuplicate.call(this, itemIndex, duplicates[0]);
		if (transfers.length === 0) return { duplicate: true, duplicates };

		const proofToken = await checkPayees.call(this, itemIndex, transfers);
		const result = await sent.record('sepa', transfers.map(toPayment), async () => {
			const { bulk_transfer: bulkTransfer } = await qontoRequest.call(this, {
				method: 'POST',
				endpoint: 'sepa/bulk_transfers',
				body: {
					vop_proof_token: proofToken,
					bank_account_id: readText(this, 'bankAccountId', itemIndex),
					...(aggregateReference !== undefined && { is_aggregated: true, reference: aggregateReference }),
					bulk_transfers: transfers.map((transfer) => ({
						...transfer.payee.target,
						client_transfer_id: randomUUID(),
						amount: transfer.amount,
						reference: transfer.reference,
						...withoutEmpty({ note: transfer.note, scheduled_date: transfer.scheduledDate }),
						...toOptionalFields(transfer),
					})),
				},
				idempotencyKey,
				approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
				itemIndex,
			});
			return bulkTransfer as IDataObject;
		});
		sent.bulkTransferIds.add(result.id as string);
		return mode === 'off' ? result : { ...result, duplicate: false, duplicates };
	},
};
