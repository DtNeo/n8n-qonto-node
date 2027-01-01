import { IDataObject } from 'n8n-workflow';

import { qontoRequest, toCalendarDate } from '../../../shared';
import { currencyField, getDocumentFields, getItems, itemsFields } from '../../documents';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from '../client/fields';
import { optionalFields, TEXTS } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a quote',
	description: 'Create a quote for a client',
	fields: [
		clientIdField,
		{
			displayName: 'Issue Date',
			name: 'issueDate',
			type: 'dateTime',
			required: true,
			default: '={{ $today }}',
		},
		{ displayName: 'Expiry Date', name: 'expiryDate', type: 'dateTime', required: true, default: '' },
		{
			displayName: 'Terms and Conditions',
			name: 'terms',
			type: 'string',
			typeOptions: { rows: 3 },
			required: true,
			default: '',
		},
		currencyField,
		...itemsFields(),
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: optionalFields,
		},
	],
	async execute(itemIndex) {
		const currency = this.getNodeParameter('currency', itemIndex) as string;
		const date = (name: string) =>
			toCalendarDate(this.getNodeParameter(name, itemIndex), this.getTimezone());
		const { quote } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'quotes',
			body: {
				client_id: readId(this, 'clientId', itemIndex),
				issue_date: date('issueDate'),
				expiry_date: date('expiryDate'),
				terms_and_conditions: this.getNodeParameter('terms', itemIndex) as string,
				currency,
				items: getItems.call(this, itemIndex, currency, (item) => ({ ...item, currency })),
				...getDocumentFields.call(
					this,
					itemIndex,
					this.getNodeParameter('additionalFields', itemIndex) as IDataObject,
					{ texts: TEXTS },
				),
			},
			itemIndex,
		});
		return quote;
	},
};
