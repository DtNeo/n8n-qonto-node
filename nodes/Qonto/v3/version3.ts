import { INodeProperties, INodePropertyCollection } from 'n8n-workflow';

/**
 * Version 3.1 differs from version 3 only in how some fields look and what they contain at first.
 * n8n fills in the default of a field that a saved node does not have, so these differences would
 * change existing workflows. Version 3 keeps its behavior with this function.
 */
export function toVersion3(field: INodeProperties): INodeProperties {
	if (field.name === 'duplicateCheck') return { ...field, default: 'off' };
	if (field.type === 'resourceLocator') {
		const { modes, ...common } = field;
		return {
			...common,
			displayName: `${field.displayName} ID`,
			type: 'string',
			default: '',
			placeholder: modes?.find(({ name }) => name === 'id')?.placeholder,
			description: `The UUID of the ${field.displayName.toLowerCase()}`,
		};
	}
	if (field.type === 'collection') {
		return { ...field, options: (field.options as INodeProperties[]).map(toVersion3) };
	}
	if (field.type === 'fixedCollection') {
		const groups = field.options as INodePropertyCollection[];
		return { ...field, options: groups.map((group) => ({ ...group, values: group.values.map(toVersion3) })) };
	}
	return field;
}
