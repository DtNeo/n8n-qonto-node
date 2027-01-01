import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { parseJson } from '../../documents';
import { idField } from '../../fields';

export const quoteIdField = idField(
	'Quote ID',
	'quoteId',
	'The UUID of a quote, from "Create Quote" or from a change of the beneficiary',
);

export const targetAccountIdField: INodeProperties = {
	displayName: 'Target Account ID',
	name: 'targetAccountId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. 123456',
	description:
		'The "target_account_id" in the output of "International Beneficiary > Create" or "Update". Qonto does not return it in lists, so keep it.',
};

export const detailsField = (description: string): INodeProperties => ({
	displayName: 'Details (JSON)',
	name: 'details',
	type: 'json',
	default: '{}',
	description,
});

/** Read an object with fields that depend on the country and the currency. */
export function readDetails(context: IExecuteFunctions, itemIndex: number): IDataObject {
	const value = context.getNodeParameter('details', itemIndex);
	const details = value === '' ? {} : parseJson.call(context, value, 'Details (JSON)', itemIndex);
	if (!details || typeof details !== 'object' || Array.isArray(details)) {
		throw new NodeOperationError(context.getNode(), '"Details (JSON)" must be an object', { itemIndex });
	}
	return details;
}
