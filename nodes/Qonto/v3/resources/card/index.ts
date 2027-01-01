import { idOperation, shortListOperation } from '../../operations';
import { Operation, Resource } from '../../types';
import { create, createMany } from './create';
import { cardIdField } from './fields';
import { getAll } from './getAll';
import { get, updateLimits, updateNickname, updateOptions, updateRestrictions } from './update';

const change = (path: string, name: string, action: string, description: string): Operation =>
	idOperation({
		name,
		value: path,
		action,
		description,
		needsOAuth2: true,
		idField: cardIdField,
		method: 'PUT',
		endpoint: (id) => `cards/${id}/${path}`,
		key: 'card',
	});

export const card: Resource = {
	name: 'Card',
	value: 'card',
	operations: [
		getAll,
		get,
		create,
		createMany,
		updateLimits,
		updateOptions,
		updateRestrictions,
		updateNickname,
		change('lock', 'Lock', 'Lock a card', 'Block a card until somebody unlocks it'),
		{
			...change('unlock', 'Unlock', 'Unlock a card', 'Make a locked card work again. Qonto may keep its own locks.'),
			isLockedForAgents: true,
		},
		change('lost', 'Report as Lost', 'Report a card as lost', 'Block a physical card permanently'),
		change('stolen', 'Report as Stolen', 'Report a card as stolen', 'Block a physical card permanently'),
		change('discard', 'Discard', 'Discard a card', 'Block a card permanently. This cannot be undone.'),
		idOperation({
			name: 'Get Details URL',
			value: 'getDetailsUrl',
			isLockedForAgents: true,
			action: 'Get the URL with the details of a card',
			description:
				'Get an address that shows the number of the card after an approval. Treat it like the card itself.',
			needsOAuth2: true,
			idField: cardIdField,
			endpoint: (id) => `cards/${id}/data_view`,
			key: '',
		}),
		{
			...shortListOperation({
				action: 'Get the appearances of cards',
				description: 'Get the designs of the card types with their images',
				needsOAuth2: true,
				endpoint: 'cards/appearances',
				key: 'card_type_appearances',
			}),
			name: 'Get Appearances',
			value: 'getAppearances',
		},
	],
};
