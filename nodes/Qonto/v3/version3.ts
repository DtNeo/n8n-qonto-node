import { INodeProperties } from 'n8n-workflow';

/**
 * Version 3.1 differs from version 3 only in how some fields look and what they contain at first.
 * n8n fills in the default of a field that a saved node does not have, so these differences would
 * change existing workflows. Version 3 keeps its behavior with this function.
 */
export function toVersion3(field: INodeProperties): INodeProperties {
	return field.name === 'duplicateCheck' ? { ...field, default: 'off' } : field;
}
