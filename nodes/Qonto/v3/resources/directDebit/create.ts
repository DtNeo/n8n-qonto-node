import { qontoRequest } from '../../../shared';
import { duplicateFields, findDirectDebit, sendOnce } from '../../duplicates';
import { bankAccountField, idField } from '../../fields';
import { readText } from '../../operations';
import { clientField, readId } from '../../searchFields';
import { Operation } from '../../types';
import { paymentFields, readPayment } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a direct debit',
	description: 'Collect money from the account of a client once or regularly',
	needsOAuth2: true,
	fields: [
		clientField(),
		{
			displayName: 'Mandate',
			name: 'mandate',
			type: 'options',
			options: [
				{ name: 'Existing', value: 'existing', description: 'A mandate of the client' },
				{
					name: 'New',
					value: 'new',
					description: 'Qonto collects the money after the client has signed the new mandate',
				},
			],
			default: 'existing',
			description: 'The permission of the client to collect money',
		},
		{
			...idField('Mandate ID', 'mandateId', 'The UUID of the mandate, for example from "Direct Debit Mandate > Get Many"'),
			displayOptions: { show: { mandate: ['existing'] } },
		},
		{
			displayName: 'Send Mandate by Email',
			name: 'sendMandate',
			type: 'boolean',
			default: true,
			displayOptions: { show: { mandate: ['new'] } },
			description:
				'Whether Qonto asks the client to sign by email. Otherwise, send the "sign_url" of the output to the client yourself.',
		},
		{ ...bankAccountField, displayName: 'To Bank Account Name or ID' },
		...paymentFields,
		...duplicateFields,
	],
	async execute(itemIndex, { sentPayments: sent }) {
		// Check all input before the first request
		const { amount, date, reference, frequency, schedule } = readPayment.call(this, itemIndex);
		const clientId = readId(this, 'clientId', itemIndex);
		const mandateId =
			readText(this, 'mandate', itemIndex) === 'existing' ? readText(this, 'mandateId', itemIndex) : undefined;
		const payment = { iban: clientId, amount, reference };

		return await sendOnce(this, itemIndex, {
			kind: `direct debit ${frequency}`,
			payment,
			sent,
			find: async () => await findDirectDebit.call(this, itemIndex, payment, { clientId, mandateId, frequency }),
			prepare: async () => undefined,
			send: async () => {
				const { direct_debit_subscription: directDebit } = await qontoRequest.call(this, {
					method: 'POST',
					endpoint: 'sepa/direct_debit_subscriptions',
					body: {
						direct_debit_subscription: {
							client_id: clientId,
							...(mandateId === undefined
								? { send_mandate_signature_email: this.getNodeParameter('sendMandate', itemIndex) as boolean }
								: { direct_debit_mandate_id: mandateId }),
							bank_account_id: readText(this, 'bankAccountId', itemIndex),
							initial_collection_date: date,
							amount: { value: amount, currency: 'EUR' },
							reference,
							...schedule,
						},
					},
					itemIndex,
				});
				return directDebit;
			},
		});
	},
};
