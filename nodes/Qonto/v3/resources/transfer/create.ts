import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest, toCalendarDate } from '../../../shared';
import { bankAccountField, idempotencyKeyField, withoutEmpty } from '../../fields';
import {
	amountField,
	approvalField,
	PayeeCheck,
	readAmount,
	toIban,
	toList,
	verifyPayee,
} from '../../payments';
import { Operation } from '../../types';

/** Say why the transfer was not made, so that the user can decide what to do. */
function describe({ result, matchedName }: PayeeCheck, name: string): string {
	if (result === 'CLOSE_MATCH') {
		return `The name "${name}" is only similar to the account holder${matchedName ? `, "${matchedName}"` : ''}`;
	}
	if (result === 'NO_MATCH') return `The name "${name}" does not belong to the IBAN`;
	return `The bank could not check whether the name "${name}" belongs to the IBAN`;
}

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a SEPA transfer',
	description: 'Send money to a beneficiary. The node checks first whether the name belongs to the IBAN.',
	needsOAuth2: true,
	fields: [
		{ ...bankAccountField, displayName: 'From Bank Account Name or ID' },
		{
			displayName: 'Payee',
			name: 'payee',
			type: 'options',
			options: [
				{
					name: 'Existing Beneficiary',
					value: 'beneficiary',
					description: 'A trusted beneficiary does not need an approval in the Qonto app',
				},
				{
					name: 'Name and IBAN',
					value: 'details',
					description: 'Qonto adds the payee as a beneficiary that is not trusted',
				},
			],
			default: 'beneficiary',
		},
		{
			displayName: 'Beneficiary ID',
			name: 'beneficiaryId',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { payee: ['beneficiary'] } },
			description: 'The UUID of the beneficiary, for example from "Beneficiary > Get Many"',
		},
		{
			displayName: 'Payee Name',
			name: 'payeeName',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { payee: ['details'] } },
			description: 'The name of the account holder. Qonto uses it for an existing beneficiary with the same IBAN, too.',
		},
		{
			displayName: 'Payee IBAN',
			name: 'payeeIban',
			type: 'string',
			required: true,
			default: '',
			displayOptions: { show: { payee: ['details'] } },
		},
		amountField,
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, at most 140 characters',
		},
		{
			displayName: 'Also Send If the Name Check Returns',
			name: 'acceptedResults',
			type: 'multiOptions',
			options: [
				{
					name: 'Check Not Possible',
					value: 'NOT_POSSIBLE',
					description: 'The bank of the payee does not support the check for this account',
				},
				{ name: 'Different Name', value: 'NO_MATCH', description: 'The money may go to the wrong person' },
				{ name: 'Similar Name', value: 'CLOSE_MATCH', description: 'For example if a part of the name is missing' },
			],
			default: [],
			description:
				'The transfer is always sent if the name matches the IBAN. With any other result it stops, unless you select the result here.',
		},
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
	async execute(itemIndex, { idempotencyKeys }) {
		const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();

		// Check all input before the first request
		const amount = readAmount.call(this, itemIndex);
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const scheduledDate = fields.scheduledDate && toCalendarDate(fields.scheduledDate, this.getTimezone());

		let payee: { name: string; iban: string };
		let target: IDataObject;
		if (read('payee') === 'beneficiary') {
			const id = read('beneficiaryId');
			const { beneficiary } = await qontoRequest.call(this, {
				endpoint: `sepa/beneficiaries/${encodePathSegment(id)}`,
				itemIndex,
			});
			payee = { name: beneficiary.name, iban: beneficiary.iban };
			target = { beneficiary_id: id };
		} else {
			payee = { name: read('payeeName'), iban: toIban(read('payeeIban')) };
			target = { beneficiary: payee };
		}

		const check = await verifyPayee.call(this, itemIndex, payee);
		const accepted = this.getNodeParameter('acceptedResults', itemIndex) as string[];
		if (check.result !== 'MATCH' && !accepted.includes(check.result)) {
			throw new NodeOperationError(this.getNode(), describe(check, payee.name), {
				itemIndex,
				description:
					'The transfer was not sent. Correct the name, or allow this result under "Also Send If the Name Check Returns".',
			});
		}

		const { transfer } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'sepa/transfers',
			body: {
				vop_proof_token: check.proofToken,
				transfer: {
					...target,
					bank_account_id: read('bankAccountId'),
					amount,
					reference: read('reference'),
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
};
