import { INodeProperties } from 'n8n-workflow';

import { idField } from '../../fields';

export const beneficiaryIdField = idField(
	'Beneficiary ID',
	'beneficiaryId',
	'The UUID of the beneficiary',
);

export const beneficiaryIdsField: INodeProperties = {
	displayName: 'Beneficiary IDs',
	name: 'beneficiaryIds',
	type: 'string',
	required: true,
	default: '',
	description: 'One or more IDs, separated by commas',
};

export const emailField: INodeProperties = {
	displayName: 'Email',
	name: 'email',
	type: 'string',
	placeholder: 'name@email.com',
	default: '',
};

export const activityTagField: INodeProperties = {
	displayName: 'Category',
	name: 'activity_tag',
	type: 'string',
	default: '',
	placeholder: 'e.g. office_rental',
	description: 'The category in Qonto for transfers to this beneficiary',
};
