import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../shared';

/** Fields and checks shared by the operations that move money. */

export const amountField: INodeProperties = {
	displayName: 'Amount (EUR)',
	name: 'amount',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. 1250.50',
	description: 'The amount in euros, with a dot and at most two decimals',
};

export function readAmount(this: IExecuteFunctions, itemIndex: number): string {
	const amount = String(this.getNodeParameter('amount', itemIndex)).trim();
	if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
		throw new NodeOperationError(this.getNode(), `"${amount}" is not a valid amount`, {
			itemIndex,
			description: 'Enter a positive number with a dot and at most two decimals, for example 1250.50.',
		});
	}
	return amount;
}

/** Read a list of IDs that is separated by commas. */
export function readIds(this: IExecuteFunctions, name: string, itemIndex: number, max: number): string[] {
	const ids = toList(this.getNodeParameter(name, itemIndex));
	if (ids.length === 0 || ids.length > max) {
		throw new NodeOperationError(this.getNode(), `Enter between 1 and ${max} IDs, not ${ids.length}`, {
			itemIndex,
		});
	}
	return ids;
}

export const toIban = (value: unknown): string => String(value ?? '').replace(/\s/g, '').toUpperCase();

/** Split text such as "a, b" into its entries. */
export const toList = (value: unknown): string[] =>
	String(value ?? '')
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);

export const approvalField: INodeProperties = {
	displayName: 'Wait for Approval (Minutes)',
	name: 'approvalMinutes',
	type: 'number',
	typeOptions: { minValue: 0, maxValue: 15 },
	default: 5,
	description:
		'How long to wait if Qonto asks you to confirm the action in the Qonto app on your paired phone. Nothing happens without your approval. Enter 0 to stop with an error instead of waiting.',
};

export interface PayeeCheck {
	/** Result of Qonto without its prefix, for example "MATCH" or "CLOSE_MATCH". */
	result: string;
	matchedName?: string;
	proofToken: string;
}

/** Ask the bank of the payee whether the name belongs to the IBAN. */
export async function verifyPayee(
	this: IExecuteFunctions,
	itemIndex: number,
	payee: { name: string; iban: string },
): Promise<PayeeCheck> {
	const response = await qontoRequest.call(this, {
		method: 'POST',
		endpoint: 'sepa/verify_payee',
		body: { iban: payee.iban, beneficiary_name: payee.name } as IDataObject,
		isReadOnly: true,
		itemIndex,
	});
	return {
		result: String(response.match_result).replace(/^MATCH_RESULT_/, ''),
		...(response.matched_name && { matchedName: response.matched_name }),
		proofToken: response.proof_token?.token,
	};
}
