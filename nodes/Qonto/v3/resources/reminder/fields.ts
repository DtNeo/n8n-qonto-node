import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { idField } from '../../fields';

export const reminderIdField = idField(
	'Reminder ID',
	'reminderId',
	'The UUID of the reminder settings, for example from "Get Many"',
);

export const recipientsField: INodeProperties = {
	displayName: 'To Email',
	name: 'sendTo',
	type: 'string',
	placeholder: 'e.g. name@email.com',
	default: '',
	description: 'One or more recipients, separated by commas',
};

export const copyField: INodeProperties = {
	displayName: 'Send Copy to Yourself',
	name: 'copyToSelf',
	type: 'boolean',
	default: false,
	description: 'Whether your organization also receives each reminder',
};

export const rulesField: INodeProperties = {
	displayName: 'Reminders',
	name: 'rules',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Reminder',
	default: {},
	description: 'Between one and five emails for each unpaid invoice',
	options: [
		{
			displayName: 'Reminder',
			name: 'rule',
			values: [
				{
					displayName: 'Days',
					name: 'days',
					type: 'number',
					typeOptions: { minValue: 1, maxValue: 999 },
					default: 7,
					description: 'Has no effect on the due date itself',
				},
				{
					displayName: 'Message',
					name: 'body',
					type: 'string',
					typeOptions: { rows: 4 },
					default: '',
				},
				{ displayName: 'Subject', name: 'title', type: 'string', required: true, default: '' },
				{
					displayName: 'When',
					name: 'operator',
					type: 'options',
					options: [
						{ name: 'After the Due Date', value: 'after' },
						{ name: 'Before the Due Date', value: 'before' },
						{ name: 'On the Due Date', value: 'on' },
					],
					default: 'after',
				},
			],
		},
	],
};

/** Convert the reminders of the editor to the format of Qonto. */
export function toRules(this: IExecuteFunctions, value: unknown, itemIndex: number): IDataObject[] {
	const { rule: rules = [] } = (value ?? {}) as { rule?: IDataObject[] };
	if (rules.length < 1 || rules.length > 5) {
		throw new NodeOperationError(this.getNode(), 'Add between one and five reminders', { itemIndex });
	}
	return rules.map(({ operator, days, title, body }) => ({
		operator,
		...(operator !== 'on' && { offset_days: days }),
		email_title: title,
		...(body ? { email_body: body } : {}),
	}));
}
