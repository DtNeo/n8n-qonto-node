import { encodePathSegment, qontoRequest } from '../../../shared';
import { choiceField } from '../../fields';
import { pagedListOperation, readText } from '../../operations';
import { Operation, Resource } from '../../types';

const nameField = {
	displayName: 'Name',
	name: 'name',
	type: 'string' as const,
	required: true,
	default: '',
	description: 'Between 2 and 100 characters',
};

const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a team',
	description: 'Create a team for members of the organization',
	needsOAuth2: true,
	fields: [nameField],
	async execute(itemIndex) {
		const { team: created } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'teams',
			body: { name: readText(this, 'name', itemIndex) },
			itemIndex,
		});
		return created;
	},
};

const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a team',
	description: 'Change the name of a team',
	needsOAuth2: true,
	fields: [choiceField('Team', 'teamId', 'getTeams', { required: true }), nameField],
	async execute(itemIndex) {
		const { team: updated } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `teams/${encodePathSegment(readText(this, 'teamId', itemIndex))}`,
			body: { name: readText(this, 'name', itemIndex) },
			itemIndex,
		});
		return updated;
	},
};

export const team: Resource = {
	name: 'Team',
	value: 'team',
	operations: [
		pagedListOperation({
			action: 'Get many teams',
			description: 'Get the teams of the organization',
			needsOAuth2: true,
			endpoint: 'teams',
			key: 'teams',
		}),
		create,
		update,
	],
};
