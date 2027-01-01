import { qontoRequest } from '../../../shared';
import { choiceField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';

export const invite: Operation = {
	name: 'Invite',
	value: 'invite',
	isLockedForAgents: true,
	action: 'Invite a member',
	description: 'Invite somebody to the organization by email',
	needsOAuth2: true,
	fields: [
		{
			displayName: 'Email',
			name: 'email',
			type: 'string',
			placeholder: 'name@email.com',
			required: true,
			default: '',
		},
		{ displayName: 'First Name', name: 'firstName', type: 'string', required: true, default: '' },
		{ displayName: 'Last Name', name: 'lastName', type: 'string', required: true, default: '' },
		{
			displayName: 'Role',
			name: 'role',
			type: 'options',
			options: [
				{ name: 'Accountant', value: 'reporting' },
				{ name: 'Employee', value: 'employee' },
			],
			default: 'employee',
		},
		choiceField('Team', 'teamId', 'getTeams'),
	],
	async execute(itemIndex) {
		const { membership } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'memberships/invite_employee_or_accountant',
			body: {
				membership: withoutEmpty({
					email: readText(this, 'email', itemIndex),
					first_name: readText(this, 'firstName', itemIndex),
					last_name: readText(this, 'lastName', itemIndex),
					role: readText(this, 'role', itemIndex),
					team_id: readText(this, 'teamId', itemIndex),
				}),
			},
			itemIndex,
		});
		return membership;
	},
};
