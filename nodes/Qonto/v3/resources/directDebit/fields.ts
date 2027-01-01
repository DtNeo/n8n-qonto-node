import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { toCalendarDate } from '../../../shared';
import { readText } from '../../operations';
import { amountField, readAmount } from '../../payments';

/** What to collect and how often. Direct debits and the payment details of a mandate share this. */
export const paymentFields: INodeProperties[] = [
	{ ...amountField, description: 'The amount of each collection in euros, with a dot and at most two decimals' },
	{
		displayName: 'First Collection',
		name: 'firstDate',
		type: 'dateTime',
		required: true,
		default: '',
		description: 'The day on which the client is debited for the first time',
	},
	{
		displayName: 'Reference',
		name: 'reference',
		type: 'string',
		required: true,
		default: '',
		description: 'The text that the client sees at the bank, at most 140 characters. Use an invoice number, for example.',
	},
	{
		displayName: 'Frequency',
		name: 'frequency',
		type: 'options',
		// eslint-disable-next-line n8n-nodes-base/node-param-options-type-unsorted-items -- sorted by length
		options: [
			{ name: 'Once', value: 'one_off' },
			{ name: 'Weekly', value: 'weekly' },
			{ name: 'Monthly', value: 'monthly' },
			{ name: 'Quarterly', value: 'quarterly' },
			{ name: 'Yearly', value: 'yearly' },
			{ name: 'Custom', value: 'custom' },
		],
		default: 'one_off',
	},
	{
		displayName: 'Every',
		name: 'interval',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 2,
		displayOptions: { show: { frequency: ['custom'] } },
	},
	{
		displayName: 'Unit',
		name: 'unit',
		type: 'options',
		options: [
			{ name: 'Months', value: 'months' },
			{ name: 'Weeks', value: 'weeks' },
			{ name: 'Years', value: 'years' },
		],
		default: 'weeks',
		displayOptions: { show: { frequency: ['custom'] } },
	},
	{
		displayName: 'Number of Collections',
		name: 'count',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 12,
		displayOptions: { show: { frequency: ['weekly', 'monthly', 'quarterly', 'yearly', 'custom'] } },
		description: 'Enter 0 to continue until you cancel it',
	},
	{
		displayName: 'Notify Client',
		name: 'notifyClient',
		type: 'boolean',
		default: true,
		description: 'Whether Qonto tells the client about each collection by email',
	},
];

export interface DirectDebitPayment {
	amount: string;
	date: string;
	reference: string;
	frequency: string;
	/** The fields for the frequency, in the format of Qonto. */
	schedule: IDataObject;
}

export function readPayment(this: IExecuteFunctions, itemIndex: number): DirectDebitPayment {
	const frequency = readText(this, 'frequency', itemIndex);
	const count = frequency === 'one_off' ? 0 : (this.getNodeParameter('count', itemIndex) as number);
	return {
		amount: readAmount.call(this, itemIndex),
		date: toCalendarDate(this.getNodeParameter('firstDate', itemIndex), this.getTimezone()),
		reference: readText(this, 'reference', itemIndex),
		frequency,
		schedule: {
			notify_client: this.getNodeParameter('notifyClient', itemIndex) as boolean,
			schedule_type: frequency,
			...(frequency === 'custom' && {
				schedule_custom_interval: this.getNodeParameter('interval', itemIndex) as number,
				schedule_custom_unit: readText(this, 'unit', itemIndex),
			}),
			...(count > 0 && { schedule_total_collection_count: count }),
		},
	};
}
