import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { encodePathSegment, qontoRequest, qontoRequestAll } from '../../../shared';
import { getLimit, idField, returnAllFields, withoutEmpty } from '../../fields';
import { idOperation, readText } from '../../operations';
import { Operation, Resource } from '../../types';
import { detailsField, quoteIdField, readDetails } from '../internationalTransfer/fields';
import { currencyField, readCurrency } from '../internationalTransfer/quote';

const beneficiaryIdField = idField(
	'Beneficiary ID',
	'internationalBeneficiaryId',
	'The UUID of the international beneficiary',
);

const typeField: INodeProperties = {
	displayName: 'Account Type',
	name: 'accountType',
	type: 'options',
	options: [
		{ name: 'ABA', value: 'aba', description: 'An account in the United States' },
		{ name: 'SWIFT', value: 'swift_code' },
	],
	default: 'swift_code',
	description: 'How the beneficiary receives the money',
};

const legalTypeField: INodeProperties = {
	displayName: 'Beneficiary Is',
	name: 'legalType',
	type: 'options',
	options: [
		{ name: 'A Company', value: 'LEGAL_TYPE_COMPANY' },
		{ name: 'A Person', value: 'LEGAL_TYPE_PERSON' },
	],
	default: 'LEGAL_TYPE_COMPANY',
};

const DETAILS_HINT =
	'The bank details, such as {"accountHolderName": "…", "accountNumber": "…", "swiftCode": "…"}. "Get Requirements" returns the names for each country. A dot in a name stands for a nested object.';

const readPayload = (context: IExecuteFunctions, itemIndex: number): IDataObject => ({
	currency: readCurrency(context, itemIndex),
	type: readText(context, 'accountType', itemIndex),
	details: readDetails(context, itemIndex),
});

/** Return one entry with everything that the next step needs. */
const toOutput = ({ beneficiary, quote, target_account_id: accountId }: IDataObject): IDataObject => ({
	...(beneficiary as IDataObject),
	// Qonto returns a number here and expects text for the transfer
	target_account_id: accountId === undefined || accountId === null ? null : String(accountId),
	...(quote ? { quote } : {}),
});

const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many international beneficiaries',
	description: 'Get the beneficiaries for one currency',
	needsOAuth2: true,
	fields: [currencyField, ...returnAllFields],
	async execute(itemIndex) {
		return await qontoRequestAll.call(this, {
			endpoint: 'international/beneficiaries',
			key: 'beneficiaries',
			query: { currency: readCurrency(this, itemIndex) },
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};

const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create an international beneficiary',
	description: 'Add somebody to whom you can send international transfers',
	needsOAuth2: true,
	fields: [
		quoteIdField,
		currencyField,
		typeField,
		legalTypeField,
		{
			displayName: 'Own Account',
			name: 'isOwnAccount',
			type: 'boolean',
			default: false,
			description: 'Whether the account belongs to your own organization',
		},
		detailsField(DETAILS_HINT),
	],
	async execute(itemIndex) {
		const response = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'international/beneficiaries',
			body: {
				quote_id: readText(this, 'quoteId', itemIndex),
				payload: {
					...readPayload(this, itemIndex),
					legal_type: readText(this, 'legalType', itemIndex),
					owned_by_customer: this.getNodeParameter('isOwnAccount', itemIndex) as boolean,
				},
			},
			itemIndex,
		});
		return toOutput(response);
	},
};

const update: Operation = {
	name: 'Update',
	value: 'update',
	isLockedForAgents: true,
	action: 'Update an international beneficiary',
	description: 'Replace the bank details, or get the target account ID of a beneficiary again',
	needsOAuth2: true,
	fields: [beneficiaryIdField, quoteIdField, currencyField, typeField, detailsField(DETAILS_HINT)],
	async execute(itemIndex) {
		const response = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint: `international/beneficiaries/${encodePathSegment(readText(this, 'internationalBeneficiaryId', itemIndex))}`,
			body: { quote_id: readText(this, 'quoteId', itemIndex), payload: readPayload(this, itemIndex) },
			itemIndex,
		});
		return toOutput(response);
	},
};

const getRequirements: Operation = {
	name: 'Get Requirements',
	value: 'getRequirements',
	action: 'Get the requirements of an international beneficiary',
	description: 'Get the bank details that Qonto needs, which depend on the country and the currency',
	needsOAuth2: true,
	fields: [
		quoteIdField,
		currencyField,
		legalTypeField,
		detailsField('The data you have so far. Some answers lead to further questions.'),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ ...typeField, description: 'Only return the requirements of this type' },
				{ ...beneficiaryIdField, required: false, description: 'Check a beneficiary that exists' },
			],
		},
	],
	async execute(itemIndex) {
		const fields = this.getNodeParameter('additionalFields', itemIndex) as IDataObject;
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'international/beneficiaries/requirements',
			body: {
				quote_id: readText(this, 'quoteId', itemIndex),
				...withoutEmpty({ beneficiary_id: fields.internationalBeneficiaryId }),
				payload: {
					currency: readCurrency(this, itemIndex),
					legal_type: readText(this, 'legalType', itemIndex),
					details: readDetails(this, itemIndex),
					...withoutEmpty({ type: fields.accountType }),
				},
			},
			isReadOnly: true,
			itemIndex,
		});
	},
};

export const internationalBeneficiary: Resource = {
	name: 'International Beneficiary',
	value: 'internationalBeneficiary',
	operations: [
		getAll,
		create,
		update,
		idOperation({
			name: 'Delete',
			value: 'delete',
			action: 'Delete an international beneficiary',
			description: 'Delete an international beneficiary permanently',
			needsOAuth2: true,
			idField: beneficiaryIdField,
			method: 'DELETE',
			endpoint: (id) => `international/beneficiaries/${id}`,
		}),
		getRequirements,
	],
};
