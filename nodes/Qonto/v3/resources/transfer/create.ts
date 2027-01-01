import { IDataObject } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { duplicateFields, findSepaTransfer, listSepaTransfers, sendOnce } from '../../duplicates';
import { bankAccountField, idempotencyKeyField, withoutEmpty } from '../../fields';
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
	action: 'Create a SEPA transfer',
	description: 'Send money to a beneficiary. The node checks first whether the name belongs to the IBAN.',
	needsOAuth2: true,
	fields: [
		{ ...bankAccountField, displayName: 'From Bank Account Name or ID' },
		...payeeFields,
		amountField,
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, at most 140 characters',
		},
		...duplicateFields,
		nameCheckField,
		approvalField,
		idempotencyKeyField('transfer'),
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
				{
					displayName: 'Scheduled Date',
					name: 'scheduledDate',
					type: 'dateTime',
					default: '',
					description: 'The day of the transfer. Qonto sends it as soon as possible if this is empty.',
				},
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys, sentPayments: sent }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();

		// Check all input before the first request
		const amount = readAmount.call(this, itemIndex);
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const scheduledDate = fields.scheduledDate && toCalendarDate(fields.scheduledDate, this.getTimezone());

		const payee = await readPayee.call(this, itemIndex);
		const reference = read('reference');
		const payment = { iban: payee.iban, beneficiaryId: payee.target.beneficiary_id as string, amount, reference };
		return await sendOnce(this, itemIndex, {
			kind: 'sepa',
			payment,
			sent,
			find: async () => {
				const transfers = await listSepaTransfers.call(this, itemIndex, sent);
				return await findSepaTransfer.call(this, itemIndex, transfers, payment);
			},
			prepare: async () => await checkPayee.call(this, itemIndex, payee),
			send: async (check) => {
				const { transfer } = await qontoRequest.call(this, {
					method: 'POST',
					endpoint: 'sepa/transfers',
					body: {
						vop_proof_token: check.proofToken,
						transfer: {
							...payee.target,
							bank_account_id: read('bankAccountId'),
							amount,
							reference,
							...withoutEmpty({
								note: fields.note,
								scheduled_date: scheduledDate,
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
