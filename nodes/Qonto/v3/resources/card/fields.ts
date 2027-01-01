import { IDataObject, INodeProperties } from 'n8n-workflow';

import { idField } from '../../fields';

export const cardIdField = idField('Card ID', 'cardId', 'The UUID of the card');

export const categoriesField: INodeProperties = {
	displayName: 'Allowed Categories',
	name: 'categories',
	type: 'multiOptions',
	options: [
		{ name: 'ATM', value: 'atm' },
		{ name: 'Finance', value: 'finance' },
		{ name: 'Food and Grocery', value: 'food_and_grocery' },
		{ name: 'Hardware and Equipment', value: 'hardware_and_equipment' },
		{ name: 'IT and Electronics', value: 'it_and_electronics' },
		{ name: 'Legal and Accounting', value: 'legal_and_accounting' },
		{ name: 'Office Supply', value: 'office_supply' },
		{ name: 'Restaurant and Bar', value: 'restaurant_and_bar' },
		{ name: 'Tax', value: 'tax' },
		{ name: 'Transport', value: 'transport' },
		{ name: 'Utility', value: 'utility' },
	],
	default: [],
	description: 'All categories are allowed if none is selected. A selection needs the Qonto plan Team or higher.',
};

export const activeDaysField: INodeProperties = {
	displayName: 'Active Days',
	name: 'activeDays',
	type: 'multiOptions',
	 
	options: [
		{ name: 'Monday', value: 1 },
		{ name: 'Tuesday', value: 2 },
		{ name: 'Wednesday', value: 3 },
		{ name: 'Thursday', value: 4 },
		{ name: 'Friday', value: 5 },
		{ name: 'Saturday', value: 6 },
		{ name: 'Sunday', value: 7 },
	],
	default: [1, 2, 3, 4, 5, 6, 7],
	description: 'The days on which the card works',
};

const limitField = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	type: 'number',
	typeOptions: { minValue: 0, numberPrecision: 0 },
	default: 0,
	description,
});

const NO_LIMIT = 'In whole euros. Enter 0 for no separate limit.';

export const dailyLimitField = limitField('Daily Payment Limit', 'dailyLimit', NO_LIMIT);
export const transactionLimitField = limitField('Limit per Payment', 'transactionLimit', NO_LIMIT);
export const atmDailyLimitField = limitField('Daily ATM Limit', 'atmDailyLimit', NO_LIMIT);
export const atmMonthlyLimitField = limitField('Monthly ATM Limit', 'atmMonthlyLimit', 'In whole euros');
export const monthlyLimitField = limitField('Monthly Payment Limit', 'monthlyLimit', 'In whole euros');
export const lifespanLimitField = limitField(
	'Total Limit',
	'lifespanLimit',
	'In whole euros, for the whole time in which the card is valid',
);

/** Convert the limits that were entered. A limit with an on/off option is turned off with 0. */
export function toLimits(values: IDataObject): IDataObject {
	const limits: IDataObject = {};
	for (const [name, parameter] of Object.entries({
		monthlyLimit: 'payment_monthly_limit',
		atmMonthlyLimit: 'atm_monthly_limit',
		lifespanLimit: 'payment_lifespan_limit',
	})) {
		if (values[name] !== undefined) limits[parameter] = values[name];
	}
	for (const [name, parameter] of Object.entries({
		dailyLimit: 'payment_daily_limit',
		transactionLimit: 'payment_transaction_limit',
		atmDailyLimit: 'atm_daily_limit',
	})) {
		if (values[name] === undefined) continue;
		const isOn = Number(values[name]) > 0;
		limits[`${parameter}_option`] = isOn;
		if (isOn) limits[parameter] = values[name];
	}
	return limits;
}

export const optionFields: INodeProperties[] = [
	{
		displayName: 'ATM Withdrawals',
		name: 'atm_option',
		type: 'boolean',
		default: false,
		description: 'Whether the card can withdraw cash',
	},
	{
		displayName: 'Contactless Payments',
		name: 'nfc_option',
		type: 'boolean',
		default: true,
		description: 'Whether the card can pay contactless',
	},
	{
		displayName: 'Online Payments',
		name: 'online_option',
		type: 'boolean',
		default: true,
		description: 'Whether the card can pay online',
	},
	{
		displayName: 'Payments Abroad',
		name: 'foreign_option',
		type: 'boolean',
		default: true,
		description: 'Whether the card can pay in other countries',
	},
];
