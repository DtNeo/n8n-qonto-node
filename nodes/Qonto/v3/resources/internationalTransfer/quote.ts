import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { readAmount } from '../../payments';
import { Operation } from '../../types';

/** The price of an international transfer: the exchange rate and the fees, valid for a short time. */

export const currencyField: INodeProperties = {
	displayName: 'Currency',
	name: 'currency',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. USD',
	description: 'Three-letter code of the currency that the beneficiary receives',
};

export const quoteFields: INodeProperties[] = [
	currencyField,
	{
		displayName: 'Amount Is',
		name: 'fixedSide',
		type: 'options',
		options: [
			{
				name: 'What the Beneficiary Receives',
				value: 'target',
				description: 'The amount is in the currency above, for example the amount of an invoice',
			},
			{ name: 'What You Send', value: 'source', description: 'The amount is in euros' },
		],
		default: 'target',
	},
	{
		displayName: 'Amount',
		name: 'amount',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 1250.50',
		description: 'With a dot and at most two decimals',
	},
];

export interface QuoteRequest {
	side: 'source' | 'target';
	amount: string;
	/** Currency of the amount. */
	currency: string;
	targetCurrency: string;
}

export function readCurrency(context: IExecuteFunctions, itemIndex: number): string {
	const currency = readText(context, 'currency', itemIndex).toUpperCase();
	if (!/^[A-Z]{3}$/.test(currency)) {
		throw new NodeOperationError(context.getNode(), `"${currency}" is not a valid currency`, {
			itemIndex,
			description: 'Enter a code with three letters, for example USD.',
		});
	}
	return currency;
}

export function readQuoteRequest(this: IExecuteFunctions, itemIndex: number): QuoteRequest {
	const side = readText(this, 'fixedSide', itemIndex) as QuoteRequest['side'];
	const targetCurrency = readCurrency(this, itemIndex);
	return {
		side,
		amount: readAmount.call(this, itemIndex),
		currency: side === 'source' ? 'EUR' : targetCurrency,
		targetCurrency,
	};
}

export async function requestQuote(
	this: IExecuteFunctions,
	itemIndex: number,
	{ side, amount, targetCurrency }: QuoteRequest,
): Promise<IDataObject> {
	const { quote } = await qontoRequest.call(this, {
		method: 'POST',
		endpoint: 'international/quotes',
		body: { source_currency: 'EUR', target_currency: targetCurrency, [`${side}_amount`]: amount },
		itemIndex,
	});
	return quote;
}

export const createQuote: Operation = {
	name: 'Create Quote',
	value: 'createQuote',
	action: 'Create a quote for an international transfer',
	description: 'Get the exchange rate and the fees. This moves no money, and the quote expires after a while.',
	needsOAuth2: true,
	fields: quoteFields,
	async execute(itemIndex) {
		return await requestQuote.call(this, itemIndex, readQuoteRequest.call(this, itemIndex));
	},
};
