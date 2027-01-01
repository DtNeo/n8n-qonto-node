import { IDataObject } from 'n8n-workflow';

import { qontoRequest, qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, idField, returnAllFields, withoutEmpty } from '../../fields';
import { idOperation } from '../../operations';
import { clientField, readId, toId } from '../../searchFields';
import { Operation, Resource } from '../../types';
import { paymentFields, readPayment } from '../directDebit/fields';

const mandateIdField = idField('Mandate ID', 'mandateId', 'The UUID of the mandate');

const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many direct debit mandates',
	description: 'Get the permissions of your clients to collect money',
	needsOAuth2: true,
	fields: [...returnAllFields, filtersField([clientField({ required: false })])],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'sepa/direct_debit_mandates',
			key: 'direct_debit_mandates',
			query: withoutEmpty({ client_id: toId(filters.clientId) }),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};

const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a direct debit mandate',
	description: 'Ask a client for the permission to collect money. This collects nothing.',
	needsOAuth2: true,
	fields: [
		clientField(),
		{
			displayName: 'Send by Email',
			name: 'sendEmail',
			type: 'boolean',
			default: false,
			description:
				'Whether Qonto asks the client to sign by email. Otherwise, send the "sign_url" of the output to the client yourself.',
		},
		{
			displayName: 'Mention First Payment',
			name: 'hasPayment',
			type: 'boolean',
			default: false,
			description:
				'Whether the client sees the amount and the date when signing. To collect the money, you still have to create a direct debit.',
		},
		...paymentFields.map((field) => ({
			...field,
			displayOptions: { show: { ...field.displayOptions?.show, hasPayment: [true] } },
		})),
	],
	async execute(itemIndex) {
		const payment = (this.getNodeParameter('hasPayment', itemIndex) as boolean)
			? readPayment.call(this, itemIndex)
			: undefined;
		const { direct_debit_mandate: mandate } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'sepa/direct_debit_mandates',
			body: {
				direct_debit_mandate: {
					client_id: readId(this, 'clientId', itemIndex),
					send_mandate_signature_email: this.getNodeParameter('sendEmail', itemIndex) as boolean,
					...(payment && {
						payment_info: {
							first_payment: {
								collection_date: payment.date,
								amount: { value: payment.amount, currency: 'EUR' },
								reference: payment.reference,
							},
							...payment.schedule,
						},
					}),
				},
			},
			itemIndex,
		});
		return mandate;
	},
};

export const directDebitMandate: Resource = {
	name: 'Direct Debit Mandate',
	value: 'directDebitMandate',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a direct debit mandate',
			description: 'Get whether the client has signed the mandate',
			needsOAuth2: true,
			idField: mandateIdField,
			endpoint: (id) => `sepa/direct_debit_mandates/${id}`,
			key: 'direct_debit_mandate',
		}),
		create,
		idOperation({
			name: 'Cancel',
			value: 'cancel',
			action: 'Cancel a direct debit mandate',
			description: 'End a mandate permanently. This is not possible while Qonto collects money with it.',
			needsOAuth2: true,
			idField: mandateIdField,
			method: 'POST',
			endpoint: (id) => `sepa/direct_debit_mandates/${id}/cancel`,
		}),
	],
};
