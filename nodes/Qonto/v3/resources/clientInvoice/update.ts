import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { currencyField, getDocumentFields, getItems, itemsFields } from '../../documents';
import { clientField, readId, toId } from '../../searchFields';
import { Operation } from '../../types';
import { clientInvoiceIdField, DATES, optionalFields, TEXTS } from './fields';

export const update: Operation = {
	name: 'Update Draft',
	value: 'update',
	action: 'Update a draft of a client invoice',
	description: 'Change a client invoice that is still a draft',
	fields: [
		clientInvoiceIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				clientField({ required: false }),
				{ displayName: 'Due Date', name: 'dueDate', type: 'dateTime', default: '' },
				{ displayName: 'Issue Date', name: 'issueDate', type: 'dateTime', default: '' },
				{ displayName: 'Payment IBAN', name: 'iban', type: 'string', default: '' },
				...optionalFields,
			],
		},
		{
			displayName: 'Replace Items',
			name: 'replaceItems',
			type: 'boolean',
			default: false,
			description: 'Whether to replace all items of the draft',
		},
		...[currencyField, ...itemsFields()].map((field) => ({
			...field,
			displayOptions: { show: { ...field.displayOptions?.show, replaceItems: [true] } },
		})),
	],
	async execute(itemIndex) {
		const id = readId(this, 'clientInvoiceId', itemIndex);
		const fields = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		if (fields.clientId) fields.clientId = toId(fields.clientId);
		const body = getDocumentFields.call(this, itemIndex, fields, {
			dates: { ...DATES, dueDate: 'due_date', issueDate: 'issue_date' },
			texts: { ...TEXTS, clientId: 'client_id' },
		});
		if (fields.iban) body.payment_methods = { iban: (fields.iban as string).replace(/\s/g, '') };
		if (this.getNodeParameter('replaceItems', itemIndex) as boolean) {
			body.items = getItems.call(this, itemIndex, this.getNodeParameter('currency', itemIndex) as string);
		}
		if (Object.keys(body).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}

		const { client_invoice: invoice } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `client_invoices/${encodePathSegment(id)}`,
			body,
			itemIndex,
		});
		return invoice;
	},
};
