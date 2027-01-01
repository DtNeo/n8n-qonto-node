import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { currencyField, getDocumentFields, getItems, itemsFields } from '../../documents';
import { Operation } from '../../types';
import { optionalFields, quoteIdField, TEXTS } from './fields';

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a quote',
	description: 'Change some details of a quote and keep the others',
	fields: [
		quoteIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ displayName: 'Expiry Date', name: 'expiryDate', type: 'dateTime', default: '' },
				{ displayName: 'Issue Date', name: 'issueDate', type: 'dateTime', default: '' },
				...optionalFields,
				{ displayName: 'Terms and Conditions', name: 'terms', type: 'string', typeOptions: { rows: 3 }, default: '' },
			],
		},
		{
			displayName: 'Replace Items',
			name: 'replaceItems',
			type: 'boolean',
			default: false,
			description: 'Whether to replace all items of the quote',
		},
		...[currencyField, ...itemsFields()].map((field) => ({
			...field,
			displayOptions: { show: { ...field.displayOptions?.show, replaceItems: [true] } },
		})),
	],
	async execute(itemIndex) {
		const id = this.getNodeParameter('quoteId', itemIndex) as string;
		const fields = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		const body = getDocumentFields.call(this, itemIndex, fields, {
			dates: { expiryDate: 'expiry_date', issueDate: 'issue_date' },
			texts: { ...TEXTS, terms: 'terms_and_conditions' },
		});
		if (this.getNodeParameter('replaceItems', itemIndex) as boolean) {
			const currency = this.getNodeParameter('currency', itemIndex) as string;
			body.currency = currency;
			body.items = getItems.call(this, itemIndex, currency, (item) => ({ ...item, currency }));
		}
		if (Object.keys(body).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}

		const { quote } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `quotes/${encodePathSegment(id)}`,
			body,
			itemIndex,
		});
		return quote;
	},
};
