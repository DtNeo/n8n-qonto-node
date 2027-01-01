import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { qontoRequest, toUtc } from '../../../shared';
import { bankAccountField, choiceField, idempotencyKeyField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { approvalField, toList } from '../../payments';
import { Operation } from '../../types';
import {
	activeDaysField,
	atmDailyLimitField,
	atmMonthlyLimitField,
	categoriesField,
	dailyLimitField,
	lifespanLimitField,
	monthlyLimitField,
	optionFields,
	toLimits,
	transactionLimitField,
} from './fields';

const PHYSICAL = ['metal', 'plus', 'standard'];
const showFor = (cardLevel: string[]) => ({ displayOptions: { show: { cardLevel } } });

const cardFields: INodeProperties[] = [
	{
		displayName: 'Card Type',
		name: 'cardLevel',
		type: 'options',
		options: [
			{ name: 'Advertising', value: 'advertising', description: 'A virtual card for online ads' },
			{ name: 'Flash', value: 'flash', description: 'A virtual card with a total limit and an end date' },
			{ name: 'Metal', value: 'metal', description: 'A physical card' },
			{ name: 'Plus', value: 'plus', description: 'A physical card' },
			{ name: 'Standard', value: 'standard', description: 'A physical card' },
			{ name: 'Virtual', value: 'virtual' },
			{ name: 'Virtual Partner', value: 'virtual_partner' },
		],
		default: 'virtual',
		description: 'Depending on your Qonto plan, a card may cost money',
	},
	{ ...bankAccountField, description: `The account that pays. ${bankAccountField.description}.` },
	{
		...monthlyLimitField,
		required: true,
		...showFor(['advertising', 'virtual', 'virtual_partner', ...PHYSICAL]),
	},
	{ ...lifespanLimitField, required: true, ...showFor(['flash']) },
	{
		displayName: 'Valid Until',
		name: 'expiresAt',
		type: 'dateTime',
		required: true,
		default: '',
		...showFor(['flash']),
	},
	...optionFields.map((field) => ({ ...field, ...showFor(PHYSICAL) })),
	{
		...atmMonthlyLimitField,
		displayOptions: { show: { cardLevel: PHYSICAL, atm_option: [true] } },
	},
	{
		...atmDailyLimitField,
		displayOptions: { show: { cardLevel: PHYSICAL, atm_option: [true] } },
	},
	{
		displayName: 'Ship To',
		name: 'shipTo',
		type: 'options',
		options: [
			{ name: 'Address of the Organization', value: 'business' },
			{ name: 'Other Address', value: 'other' },
		],
		default: 'business',
		...showFor(PHYSICAL),
	},
	{
		displayName: 'Address',
		name: 'address',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { cardLevel: PHYSICAL, shipTo: ['other'] } },
		options: [
			{ displayName: 'City', name: 'city', type: 'string', default: '' },
			{ displayName: 'Country Code', name: 'country', type: 'string', default: '', placeholder: 'e.g. DE' },
			{ displayName: 'Line 1', name: 'first_line', type: 'string', default: '' },
			{ displayName: 'Line 2', name: 'second_line', type: 'string', default: '' },
			{ displayName: 'Name', name: 'contact_name', type: 'string', default: '' },
			{ displayName: 'Postal Code', name: 'zipcode', type: 'string', default: '' },
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		...showFor(['advertising', 'virtual', 'virtual_partner', ...PHYSICAL]),
		options: [
			{ ...activeDaysField, description: 'The days on which the card works. Has no effect on an advertising card.' },
			{
				...categoriesField,
				description: `${categoriesField.description} Has no effect on an advertising card.`,
			},
			dailyLimitField,
			{
				...transactionLimitField,
				description: `${transactionLimitField.description} Has no effect on an advertising card.`,
			},
		],
	},
	choiceField('Initiator', 'initiatorId', 'getMembers', {
		description:
			'The member who orders the card. If this is empty, the node uses the member who connected the account, which needs the scope "membership.read". Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	}),
];

/** Read everything about a new card, except for its holder. */
async function readCard(this: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const level = readText(this, 'cardLevel', itemIndex);
	const read = (name: string) => this.getNodeParameter(name, itemIndex);
	const card: IDataObject = {
		card_level: level,
		bank_account_id: readText(this, 'bankAccountId', itemIndex),
	};

	const limitName = level === 'flash' ? 'lifespanLimit' : 'monthlyLimit';
	if (!(Number(read(limitName)) > 0)) {
		throw new NodeOperationError(this.getNode(), 'Enter a limit for the card', { itemIndex });
	}
	Object.assign(card, toLimits({ [limitName]: read(limitName) } as IDataObject));

	if (level === 'flash') {
		card.pre_expires_at = toUtc(read('expiresAt'), this.getTimezone());
	} else {
		const fields = read('additionalFields') as IDataObject;
		const { activeDays, categories, dailyLimit, transactionLimit } = fields;
		Object.assign(card, toLimits({ dailyLimit }));
		if (level !== 'advertising') {
			Object.assign(
				card,
				toLimits({ transactionLimit }),
				withoutEmpty({ active_days: activeDays, categories }),
			);
		}
	}

	if (PHYSICAL.includes(level)) {
		for (const { name } of optionFields) card[name] = read(name) as boolean;
		if (card.atm_option) {
			Object.assign(
				card,
				toLimits({
					atmMonthlyLimit: read('atmMonthlyLimit'),
					atmDailyLimit: read('atmDailyLimit'),
				} as IDataObject),
			);
		}
		card.ship_to_business = read('shipTo') === 'business';
		if (!card.ship_to_business) card.address = withoutEmpty(read('address') as IDataObject);
	}

	const { organization } = await qontoRequest.call(this, { endpoint: 'organization', itemIndex });
	card.organization_id = organization.id;
	card.initiator_id = readText(this, 'initiatorId', itemIndex);
	if (!card.initiator_id) {
		const { membership } = await qontoRequest.call(this, { endpoint: 'membership', itemIndex });
		card.initiator_id = membership.id;
	}
	return card;
}

export const create: Operation = {
	name: 'Create',
	value: 'create',
	isLockedForAgents: true,
	action: 'Create a card',
	description: 'Order a virtual or a physical card for a member',
	needsOAuth2: true,
	fields: [
		choiceField('Holder', 'holderId', 'getMembers', { required: true }),
		...cardFields,
		approvalField,
		idempotencyKeyField('card'),
	],
	async execute(itemIndex, { idempotencyKeys }) {
		const idempotencyKey = idempotencyKeys.get(itemIndex);
		const card = await readCard.call(this, itemIndex);
		const { card: created } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cards',
			body: { card: { ...card, holder_id: readText(this, 'holderId', itemIndex) } },
			idempotencyKey,
			approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
			itemIndex,
		});
		return created;
	},
};

export const createMany: Operation = {
	name: 'Create Many',
	value: 'createMany',
	isLockedForAgents: true,
	action: 'Create cards for many members',
	description:
		'Order the same card for up to 50 members with one approval. Running this again orders the cards again.',
	needsOAuth2: true,
	fields: [
		{
			displayName: 'Holder IDs',
			name: 'holderIds',
			type: 'string',
			required: true,
			default: '',
			description: 'The UUIDs of the members, separated by commas',
		},
		...cardFields,
		approvalField,
	],
	async execute(itemIndex) {
		const holderIds = [...new Set(toList(this.getNodeParameter('holderIds', itemIndex)))];
		if (holderIds.length === 0 || holderIds.length > 50) {
			throw new NodeOperationError(
				this.getNode(),
				`Enter between 1 and 50 members, not ${holderIds.length}`,
				{ itemIndex },
			);
		}
		const card = await readCard.call(this, itemIndex);
		const { cards } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cards_bulk',
			body: { cards: holderIds.map((holderId) => ({ card: { ...card, holder_id: holderId } })) },
			approvalMinutes: this.getNodeParameter('approvalMinutes', itemIndex) as number,
			itemIndex,
		});
		// Qonto documents the entries both with and without a name around them
		return cards.map((entry: IDataObject) => entry.card ?? entry);
	},
};
