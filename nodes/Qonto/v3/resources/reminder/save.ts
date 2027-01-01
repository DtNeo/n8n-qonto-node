import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { toList } from '../../payments';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField } from '../client/fields';
import { copyField, recipientsField, reminderIdField, rulesField, toRules } from './fields';

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create reminders for a client',
	description: 'Let Qonto send reminders for all unpaid invoices of a client by email',
	fields: [
		clientIdField,
		{ ...recipientsField, required: true },
		rulesField,
		copyField,
		{
			displayName: 'Replace Existing',
			name: 'replaceExisting',
			type: 'boolean',
			default: false,
			description: 'Whether to replace the reminders that the client already has. Otherwise, the node stops with an error.',
		},
	],
	async execute(itemIndex) {
		const clientId = readId(this, 'clientId', itemIndex);
		const rules = toRules.call(this, this.getNodeParameter('rules', itemIndex), itemIndex);

		// Qonto replaces existing reminders without a warning
		if (!(this.getNodeParameter('replaceExisting', itemIndex) as boolean)) {
			const { reminders } = await qontoRequest.call(this, {
				endpoint: 'reminders',
				query: { filter: { client_id: clientId } },
				itemIndex,
			});
			if (reminders.length > 0) {
				throw new NodeOperationError(this.getNode(), 'The client already has reminders', {
					itemIndex,
					description: `Use "Update" with the ID ${reminders[0].id}, or turn on "Replace Existing".`,
				});
			}
		}

		const { reminder } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'reminders',
			body: {
				client_id: clientId,
				send_to: toList(this.getNodeParameter('sendTo', itemIndex)),
				copy_to_self: this.getNodeParameter('copyToSelf', itemIndex) as boolean,
				rules,
			},
			itemIndex,
		});
		return reminder;
	},
};

/** Only the fields that Qonto accepts again. */
const toRule = ({ operator, offset_days: days, email_title: title, email_body: body }: IDataObject) => ({
	operator,
	...(operator !== 'on' && { offset_days: days }),
	email_title: title,
	...(body ? { email_body: body } : {}),
});

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update the reminders for a client',
	description: 'Change the recipients or the reminders and keep the other settings',
	fields: [
		reminderIdField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [
				{ ...rulesField, description: 'These replace all current reminders' },
				copyField,
				recipientsField,
			],
		},
	],
	async execute(itemIndex) {
		const fields = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		if (Object.keys(fields).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}
		const rules = fields.rules ? toRules.call(this, fields.rules, itemIndex) : undefined;
		const recipients = toList(fields.sendTo);
		const endpoint = `reminders/${encodePathSegment(readText(this, 'reminderId', itemIndex))}`;

		// Qonto replaces all settings, so the others have to be sent again
		const { reminder: current } = await qontoRequest.call(this, { endpoint, itemIndex });
		const { reminder } = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint,
			body: {
				send_to: recipients.length > 0 ? recipients : current.send_to,
				copy_to_self: fields.copyToSelf ?? current.copy_to_self,
				rules: rules ?? current.rules.map(toRule),
			},
			itemIndex,
		});
		return reminder;
	},
};
