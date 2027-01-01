import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

import { qontoRequest, toUuid } from '../../../shared';
import { duplicateFields, findInternationalTransfer, sendOnce } from '../../duplicates';
import { bankAccountField, idempotencyKeyField, idField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { approvalField, toList } from '../../payments';
import { Operation } from '../../types';
import { detailsField, readDetails, targetAccountIdField } from './fields';
import { quoteFields, readQuoteRequest, requestQuote } from './quote';

/** Stop if the exchange rate or the fees make the transfer more expensive than the user allows. */
function checkCost(this: IExecuteFunctions, itemIndex: number, quote: IDataObject, maximum: number): void {
	const source = quote.source_amount as IDataObject;
	const fees = (quote.fees as IDataObject | undefined)?.total_amount as IDataObject | undefined;
	const isKnown = source?.currency === 'EUR' && fees?.currency === 'EUR';
	const cost = Number(source?.value) + Number(fees?.value);
	if (isKnown && cost <= maximum) return;
	throw new NodeOperationError(
		this.getNode(),
		isKnown
			? `The transfer costs ${cost.toFixed(2)} EUR with fees, which is more than ${maximum} EUR`
			: 'The cost of the transfer in euros is not known',
		{ itemIndex, description: 'No money was sent.' },
	);
}

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create an international transfer',
	description: 'Send money in another currency or to a country outside of SEPA, at the current exchange rate',
	needsOAuth2: true,
	fields: [
		{ ...bankAccountField, displayName: 'From Bank Account Name or ID' },
		idField('Beneficiary ID', 'internationalBeneficiaryId', 'The UUID of the international beneficiary'),
		targetAccountIdField,
		...quoteFields,
		{
			displayName: 'Reference',
			name: 'reference',
			type: 'string',
			required: true,
			default: '',
			description: 'The text shown on the transfer, such as an invoice number',
		},
		detailsField(
			'Other data that the country of the beneficiary needs, such as {"transferPurpose": "…"}. "Get Requirements" returns the names and the allowed values.',
		),
		...duplicateFields,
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
					description: 'IDs from "Attachment > Upload", separated by commas',
				},
				{
					displayName: 'Maximum Cost (EUR)',
					name: 'maximumCost',
					type: 'number',
					typeOptions: { minValue: 0, numberPrecision: 2 },
					default: 0,
					description: 'Send nothing if the transfer costs more in euros, including the fees',
				},
			],
		},
	],
	async execute(itemIndex, { idempotencyKeys, sentPayments: sent }) {
		// Check all input before the first request
		const request = readQuoteRequest.call(this, itemIndex);
		const idempotencyKey = toUuid(idempotencyKeys.get(itemIndex));
		const reference = readText(this, 'reference', itemIndex);
		const details = { ...readDetails(this, itemIndex), reference };
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		const beneficiaryId = readText(this, 'internationalBeneficiaryId', itemIndex);
		const payment = { iban: beneficiaryId, beneficiaryId, amount: request.amount, reference };

		return await sendOnce(this, itemIndex, {
			kind: `international ${request.side} ${request.targetCurrency}`,
			payment,
			sent,
			find: async () => await findInternationalTransfer.call(this, itemIndex, payment, request),
			prepare: async () => {
				const quote = await requestQuote.call(this, itemIndex, request);
				if (fields.maximumCost !== undefined) {
					checkCost.call(this, itemIndex, quote, Number(fields.maximumCost));
				}
				return quote;
			},
			send: async (quote) => {
				const { transfer } = await qontoRequest.call(this, {
					method: 'POST',
					endpoint: 'international/transfers',
					body: {
						beneficiary_id: beneficiaryId,
						target_account_id: readText(this, 'targetAccountId', itemIndex),
						bank_account_id: readText(this, 'bankAccountId', itemIndex),
						quote_id: quote.id,
						source_amount: quote.source_amount,
						target_amount: quote.target_amount,
						details,
						...withoutEmpty({ attachment_ids: toList(fields.attachmentIds) }),
					},
					idempotencyKey,
					approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
					itemIndex,
				});
				return { ...transfer, rate: quote.rate, fees: quote.fees };
			},
		});
	},
};
