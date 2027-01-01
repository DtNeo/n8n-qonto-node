import { IDataObject, IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { readText } from '../../operations';
import { approvalField } from '../../payments';
import { Operation } from '../../types';
import {
	activeDaysField,
	atmDailyLimitField,
	atmMonthlyLimitField,
	cardIdField,
	categoriesField,
	dailyLimitField,
	lifespanLimitField,
	monthlyLimitField,
	optionFields,
	toLimits,
	transactionLimitField,
} from './fields';

/** Cards have no endpoint for a single entry, but the list can be filtered by ID. */
async function readOne(this: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const id = readText(this, 'cardId', itemIndex);
	const { cards } = await qontoRequest.call(this, { endpoint: 'cards', query: { ids: [id] }, itemIndex });
	const card = cards.find((entry: IDataObject) => entry.id === id);
	if (!card) throw new NodeOperationError(this.getNode(), `There is no card with the ID "${id}"`, { itemIndex });
	return card;
}

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a card',
	description: 'Get a card with its limits and the amounts already spent',
	needsOAuth2: true,
	fields: [cardIdField],
	async execute(itemIndex) {
		return await readOne.call(this, itemIndex);
	},
};

async function patch(
	this: IExecuteFunctions,
	itemIndex: number,
	part: string,
	changes: IDataObject,
	approvalMinutes?: number,
): Promise<IDataObject> {
	if (Object.keys(changes).length === 0) {
		throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
	}
	const { card } = await qontoRequest.call(this, {
		method: 'PATCH',
		endpoint: `cards/${encodePathSegment(readText(this, 'cardId', itemIndex))}/${part}`,
		body: { card: changes },
		approvalMinutes,
		itemIndex,
	});
	return card;
}

const updateFields = (options: Operation['fields']): Operation['fields'][number] => ({
	displayName: 'Update Fields',
	name: 'updateFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	options,
});

export const updateLimits: Operation = {
	name: 'Update Limits',
	value: 'updateLimits',
	isLockedForAgents: true,
	action: 'Update the limits of a card',
	description: 'Change how much a card can spend. Qonto asks you to confirm this in the Qonto app.',
	needsOAuth2: true,
	fields: [
		cardIdField,
		updateFields([
			{ ...atmDailyLimitField, description: 'Only for physical cards, in whole euros. Enter 0 for no separate limit.' },
			dailyLimitField,
			transactionLimitField,
			{ ...atmMonthlyLimitField, description: 'Only for physical cards, in whole euros' },
			monthlyLimitField,
			{ ...lifespanLimitField, description: 'Only for flash cards, in whole euros' },
		]),
		approvalField,
	],
	async execute(itemIndex) {
		return await patch.call(
			this,
			itemIndex,
			'limits',
			toLimits(this.getNodeParameter('updateFields', itemIndex) as IDataObject),
			this.getNodeParameter('approvalMinutes', itemIndex) as number,
		);
	},
};

export const updateOptions: Operation = {
	name: 'Update Options',
	value: 'updateOptions',
	isLockedForAgents: true,
	action: 'Update the options of a card',
	description: 'Allow or block cash, contactless, online and foreign payments, and keep the other options',
	needsOAuth2: true,
	fields: [cardIdField, updateFields(optionFields)],
	async execute(itemIndex) {
		const changes = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		if (Object.keys(changes).length === 0) return await patch.call(this, itemIndex, 'options', changes);

		// Qonto requires all options, even those that stay the same
		const current = await readOne.call(this, itemIndex);
		const options = Object.fromEntries(optionFields.map(({ name }) => [name, changes[name] ?? current[name]]));
		return await patch.call(this, itemIndex, 'options', options);
	},
};

export const updateRestrictions: Operation = {
	name: 'Update Restrictions',
	value: 'updateRestrictions',
	isLockedForAgents: true,
	action: 'Update the restrictions of a card',
	description: 'Change the days and the categories for which the card works',
	needsOAuth2: true,
	fields: [cardIdField, updateFields([activeDaysField, categoriesField])],
	async execute(itemIndex) {
		const { activeDays, categories } = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		return await patch.call(this, itemIndex, 'restrictions', {
			...(activeDays !== undefined && { active_days: activeDays }),
			...(categories !== undefined && { categories }),
		});
	},
};

export const updateNickname: Operation = {
	name: 'Update Nickname',
	value: 'updateNickname',
	action: 'Update the nickname of a card',
	description: 'Change the name that Qonto shows for the card',
	needsOAuth2: true,
	fields: [
		cardIdField,
		{
			displayName: 'Nickname',
			name: 'nickname',
			type: 'string',
			required: true,
			default: '',
			description: 'At most 40 characters',
		},
	],
	async execute(itemIndex) {
		return await patch.call(this, itemIndex, 'nickname', {
			nickname: readText(this, 'nickname', itemIndex),
		});
	},
};
