import { randomUUID } from 'crypto';

import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { bankAccountField, idempotencyKeyField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { approvalField, describeCheck, nameCheckField } from '../../payments';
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

export const create: Operation = {
	name: 'Create',
	value: 'create',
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
		nameCheckField,
		approvalField,
		idempotencyKeyField('bulk transfer'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const transfers = await readTransfers.call(this, itemIndex);
		const proofToken = await checkPayees.call(this, itemIndex, transfers);
		const isAggregated = this.getNodeParameter('isAggregated', itemIndex) as boolean;

		const { bulk_transfer: bulkTransfer } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'sepa/bulk_transfers',
			body: {
				vop_proof_token: proofToken,
				bank_account_id: readText(this, 'bankAccountId', itemIndex),
				...(isAggregated && {
					is_aggregated: true,
					reference: readText(this, 'aggregateReference', itemIndex),
				}),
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
		return bulkTransfer;
	},
};
