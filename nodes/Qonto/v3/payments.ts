import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../shared';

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

/** Whether the check digits of an IBAN are right. This finds typing errors and masked values. */
export function isIban(iban: string): boolean {
	if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
	const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (letter) =>
		String(letter.charCodeAt(0) - 55),
	);
	return BigInt(digits) % BigInt(97) === BigInt(1);
}

/** Read an IBAN and stop if it cannot be right. */
export function readIban(this: IExecuteFunctions, value: unknown, itemIndex: number): string {
	const iban = toIban(value);
	if (!isIban(iban)) {
		throw new NodeOperationError(this.getNode(), `"${iban}" is not a valid IBAN`, { itemIndex });
	}
	return iban;
}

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

/** Say why the transfer was not made, so that the user can decide what to do. */
export function describeCheck({ result, matchedName }: PayeeCheck, name: string): string {
	if (result === 'CLOSE_MATCH') {
		return `The name "${name}" is only similar to the account holder${matchedName ? `, "${matchedName}"` : ''}`;
	}
	if (result === 'NO_MATCH') return `The name "${name}" does not belong to the IBAN`;
	return `The bank could not check whether the name "${name}" belongs to the IBAN`;
}

/** Who receives the money: a beneficiary that exists in Qonto, or a name and an IBAN. */
export const payeeFields: INodeProperties[] = [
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
];

export const nameCheckField: INodeProperties = {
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
};

export interface Payee {
	name: string;
	iban: string;
	/** How a transfer refers to the payee. */
	target: IDataObject;
}

export async function readPayee(this: IExecuteFunctions, itemIndex: number): Promise<Payee> {
	const read = (name: string) => String(this.getNodeParameter(name, itemIndex)).trim();
	if (read('payee') === 'beneficiary') {
		const id = read('beneficiaryId');
		const { beneficiary } = await qontoRequest.call(this, {
			endpoint: `sepa/beneficiaries/${encodePathSegment(id)}`,
			itemIndex,
		});
		return { name: beneficiary.name, iban: beneficiary.iban, target: { beneficiary_id: id } };
	}
	const details = {
		name: read('payeeName'),
		iban: readIban.call(this, this.getNodeParameter('payeeIban', itemIndex), itemIndex),
	};
	return { ...details, target: { beneficiary: details } };
}

/** Check the name of the payee and stop if the user did not allow the result. */
export async function checkPayee(
	this: IExecuteFunctions,
	itemIndex: number,
	payee: Payee,
): Promise<PayeeCheck> {
	const check = await verifyPayee.call(this, itemIndex, payee);
	const accepted = this.getNodeParameter('acceptedResults', itemIndex) as string[];
	if (check.result !== 'MATCH' && !accepted.includes(check.result)) {
		throw new NodeOperationError(this.getNode(), describeCheck(check, payee.name), {
			itemIndex,
			description:
				'No money was sent. Correct the name, or allow this result under "Also Send If the Name Check Returns".',
		});
	}
	return check;
}
