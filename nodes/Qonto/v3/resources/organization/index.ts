import { Resource } from '../../types';
import { get } from './get';

export const organization: Resource = {
	name: 'Organization',
	value: 'organization',
	operations: [get],
};
