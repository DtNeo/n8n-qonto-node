import { toIban, verifyPayee as verify } from '../../payments';
import { Operation } from '../../types';

export const verifyPayee: Operation = {
	name: 'Verify Payee',
	value: 'verifyPayee',
	action: 'Verify the payee of a SEPA transfer',
	description:
		'Ask the bank of a payee whether the name belongs to the IBAN. "Create" does this by itself. Qonto limits checks without a transfer.',
	needsOAuth2: true,
	fields: [
		{ displayName: 'Payee Name', name: 'payeeName', type: 'string', required: true, default: '' },
		{ displayName: 'Payee IBAN', name: 'payeeIban', type: 'string', required: true, default: '' },
	],
	async execute(itemIndex) {
		const { result, matchedName, proofToken } = await verify.call(this, itemIndex, {
			name: this.getNodeParameter('payeeName', itemIndex) as string,
			iban: toIban(this.getNodeParameter('payeeIban', itemIndex)),
		});
		return { result, matched_name: matchedName ?? null, proof_token: proofToken };
	},
};
