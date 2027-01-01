import { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { toCalendarDate } from '../../../shared';
import { idField, withoutEmpty } from '../../fields';

export const contractIdField = idField(
	'Insurance Contract ID',
	'insuranceContractId',
	'The UUID of the contract in Qonto',
);

export const nameField: INodeProperties = {
	displayName: 'Name',
	name: 'name',
	type: 'string',
	default: '',
	placeholder: 'e.g. Liability Insurance 2027',
};

export const detailFields: INodeProperties[] = [
	{
		displayName: 'Contract Number',
		name: 'contract_id',
		type: 'string',
		default: '',
		description: 'The number of the contract at the insurance company',
	},
	{ displayName: 'Expiration Date', name: 'expiration_date', type: 'dateTime', default: '' },
	{
		displayName: 'Management URL',
		name: 'service_url',
		type: 'string',
		default: '',
		description: 'Where to manage the contract',
	},
	{
		displayName: 'Origin',
		name: 'origin',
		type: 'options',
		options: [
			{ name: 'Insurance Hub', value: 'insurance_hub' },
			{ name: 'Qonto (Other)', value: 'qonto_other' },
			{ name: 'Stello', value: 'stello' },
		],
		default: 'qonto_other',
	},
	{
		displayName: 'Payment Frequency',
		name: 'payment_frequency',
		type: 'options',
		options: [
			{ name: 'Monthly', value: 'month' },
			{ name: 'Quarterly', value: 'quarter' },
			{ name: 'Twice a Year', value: 'semester' },
			{ name: 'Yearly', value: 'annual' },
		],
		default: 'annual',
	},
	{
		displayName: 'Price (EUR)',
		name: 'price',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 2 },
		default: 0,
	},
	{
		displayName: 'Provider',
		name: 'provider_slug',
		type: 'string',
		default: '',
		placeholder: 'e.g. axa',
		description: 'The insurance company in lower case letters',
	},
	{ displayName: 'Renewal Date', name: 'renewal_date', type: 'dateTime', default: '' },
	{ displayName: 'Start Date', name: 'start_date', type: 'dateTime', default: '' },
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		options: [
			{ name: 'Action Required', value: 'action_required' },
			{ name: 'Active', value: 'active' },
			{ name: 'Archived', value: 'archived' },
			{ name: 'Expired', value: 'expired' },
			{ name: 'Pending', value: 'pending_others' },
			{ name: 'Pending Payment', value: 'pending_payment' },
		],
		default: 'active',
	},
	{
		displayName: 'Troubleshooting URL',
		name: 'troubleshooting_url',
		type: 'string',
		default: '',
		description: 'Where to get help if the contract is not active',
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'string',
		default: '',
		placeholder: 'e.g. business_liability',
	},
];

export function toContract(this: IExecuteFunctions, { price, ...details }: IDataObject): IDataObject {
	const contract = withoutEmpty(details);
	for (const name of ['expiration_date', 'renewal_date', 'start_date']) {
		if (contract[name]) contract[name] = toCalendarDate(contract[name], this.getTimezone());
	}
	if (price !== undefined) contract.price = { value: String(price), currency: 'EUR' };
	return contract;
}
