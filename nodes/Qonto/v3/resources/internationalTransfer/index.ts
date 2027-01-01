import { qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { idOperation, readText, shortListOperation } from '../../operations';
import { Operation, Resource } from '../../types';
import { create } from './create';
import { detailsField, quoteIdField, readDetails, targetAccountIdField } from './fields';
import { getAll } from './getAll';
import { createQuote } from './quote';

const getRequirements: Operation = {
	name: 'Get Requirements',
	value: 'getRequirements',
	action: 'Get the requirements of an international transfer',
	description: 'Get the data that Qonto needs for a transfer, which depends on the country and the currency',
	needsOAuth2: true,
	fields: [
		quoteIdField,
		targetAccountIdField,
		detailsField('The data you have so far. Some answers lead to further questions.'),
	],
	async execute(itemIndex) {
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'international/transfers/requirements',
			body: {
				quote_id: readText(this, 'quoteId', itemIndex),
				target_account_id: readText(this, 'targetAccountId', itemIndex),
				details: readDetails(this, itemIndex),
			},
			isReadOnly: true,
			itemIndex,
		});
	},
};

const checkEligibility: Operation = {
	name: 'Check Eligibility',
	value: 'checkEligibility',
	action: 'Check whether international transfers are possible',
	description: 'Check whether Qonto allows international transfers for your organization',
	needsOAuth2: true,
	fields: [],
	async execute(itemIndex) {
		return await qontoRequest.call(this, { endpoint: 'international/eligibility', itemIndex });
	},
};

export const internationalTransfer: Resource = {
	name: 'International Transfer',
	value: 'internationalTransfer',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get an international transfer',
			description: 'Get an international transfer by its ID',
			needsOAuth2: true,
			idField: idField(
				'International Transfer ID',
				'internationalTransferId',
				'The UUID of the international transfer',
			),
			endpoint: (id) => `international/transfers/${id}`,
			key: 'transfer',
		}),
		create,
		createQuote,
		getRequirements,
		{
			...shortListOperation({
				action: 'Get the currencies of international transfers',
				description: 'Get the currencies and countries to which you can send money',
				needsOAuth2: true,
				endpoint: 'international/currencies',
				query: { source: 'EUR' },
				key: 'currencies',
			}),
			name: 'Get Currencies',
			value: 'getCurrencies',
		},
		checkEligibility,
	],
};
