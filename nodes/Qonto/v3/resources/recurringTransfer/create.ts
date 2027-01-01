import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { findRecurringTransfer, runningDuplicateField, sendOnce } from '../../duplicates';
import { bankAccountField, idempotencyKeyField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import {
	amountField,
	approvalField,
	checkPayee,
	nameCheckField,
	payeeFields,
	readAmount,
	readPayee,
	toList,
} from '../../payments';
import { Operation } from '../../types';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a recurring transfer',
	description:
		'Send the same amount regularly. The node checks the name of the payee, and you have to confirm this in the Qonto app.',
	needsOAuth2: true,
	fields: [
		{ ...bankAccountField, displayName: 'From Bank Account Name or ID' },
		...payeeFields,
		{ ...amountField, description: 'The amount of each transfer in euros, with a dot and at most two decimals' },
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on each transfer, at most 140 characters',
		},
		{
			displayName: 'Frequency',
			name: 'frequency',
			type: 'options',
			// eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- sorted by length
			options: [
				{ name: 'Weekly', value: 'weekly' },
				{ name: 'Monthly', value: 'monthly' },
				{ name: 'Quarterly', value: 'quarterly' },
				{ name: 'Every Six Months', value: 'half_yearly' },
				{ name: 'Yearly', value: 'yearly' },
			],
			default: 'monthly',
		},
		{
			displayName: 'First Transfer',
			name: 'firstDate',
			type: 'dateTime',
			required: true,
			default: '',
			description: 'The day of the first transfer, which must be in the future',
		},
		{
			displayName: 'Ends',
			name: 'ends',
			type: 'options',
			options: [
				{ name: 'Never', value: 'never', description: 'The transfers continue until you cancel them' },
				{ name: 'On a Date', value: 'date' },
			],
			default: 'date',
		},
		{
			displayName: 'Last Transfer',
			name: 'lastDate',
			type: 'dateTime',
			required: true,
			default: '',
			displayOptions: { show: { ends: ['date'] } },
		},
		runningDuplicateField,
		nameCheckField,
		approvalField,
		idempotencyKeyField('recurring transfer'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{
					displayName: 'Attachment IDs',
					name: 'attachmentIds',
					type: 'string',
					default: '',
					description:
						'Up to five IDs from "Attachment > Upload", separated by commas. Qonto requires one above 30,000 euros.',
				},
				{ displayName: 'Note', name: 'note', type: 'string', default: '', description: 'An internal note' },
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys, sentPayments: sent }) {
		// Check all input before the first request
		const amount = readAmount.call(this, itemIndex);
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const readDate = (name: string) => toCalendarDate(this.getNodeParameter(name, itemIndex), this.getTimezone());
		const firstDate = readDate('firstDate');
		const lastDate = readText(this, 'ends', itemIndex) === 'date' ? readDate('lastDate') : undefined;
		if (lastDate !== undefined && lastDate <= firstDate) {
			throw new NodeOperationError(this.getNode(), 'The last transfer must be after the first one', {
				itemIndex,
			});
		}

		const payee = await readPayee.call(this, itemIndex);
		const reference = readText(this, 'reference', itemIndex);
		const frequency = readText(this, 'frequency', itemIndex);
		const payment = { iban: payee.iban, beneficiaryId: payee.target.beneficiary_id as string, amount, reference };
		return await sendOnce(this, itemIndex, {
			kind: `recurring ${frequency}`,
			payment,
			sent,
			find: async () => await findRecurringTransfer.call(this, itemIndex, payment, frequency),
			prepare: async () => await checkPayee.call(this, itemIndex, payee),
			send: async (check) => {
				const { recurring_transfer: transfer } = await qontoRequest.call(this, {
					method: 'POST',
					endpoint: 'sepa/recurring_transfers',
					body: {
						vop_proof_token: check.proofToken,
						recurring_transfer: {
							...payee.target,
							bank_account_id: readText(this, 'bankAccountId', itemIndex),
							amount,
							reference,
							frequency,
							first_execution_date: firstDate,
							...withoutEmpty({
								last_execution_date: lastDate,
								note: fields.note,
								attachment_ids: toList(fields.attachmentIds),
							}),
						},
					},
					idempotencyKey,
					approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
					itemIndex,
				});
				return { ...transfer, payee_check: check.result };
			},
		});
	},
};
