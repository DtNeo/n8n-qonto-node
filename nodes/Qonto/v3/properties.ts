/* eslint-disable n8n-nodes-base/node-param-default-missing -- the rule cannot resolve computed defaults */
import { INodeProperties } from 'n8n-workflow';

import { canSimplify, simplifyField } from './simplify';
import { Operation, Resource } from './types';

const getResourceField = (resources: Resource[]): INodeProperties => ({
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: resources.map(({ name, value }) => ({ name, value })),
	default: resources[0].value,
});

const getOperationField = ({ value: resource, operations }: Resource): INodeProperties => ({
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: operations.map(({ name, value, action, description, needsOAuth2 }) => ({
		name,
		value,
		action,
		description: needsOAuth2 ? `${description.replace(/\.$/, '')}. Needs OAuth2.` : description,
	})),
	default: operations[0].value,
});

const getFields = (resource: Resource, { value, fields }: Operation): INodeProperties[] =>
	canSimplify(resource.value, value) ? [...fields, simplifyField] : fields;

/** Show one field to people and another one to those who set up the node as a tool for an AI agent. */
const splitForTools = (field: INodeProperties, toolField?: INodeProperties): INodeProperties[] => [
	// An n8n that does not know "@tool" shows the normal field
	{ ...field, displayOptions: { ...field.displayOptions, hide: { '@tool': [true] } } },
	...(toolField
		? [
				{
					...toolField,
					displayOptions: { show: { ...toolField.displayOptions?.show, '@tool': [true] } },
				},
			]
		: []),
];

/**
 * Build the fields of the editor from the resources, so that both always match. `toolResources` is
 * what the node offers as a tool, if it can be one.
 */
export function buildProperties(resources: Resource[], toolResources?: Resource[]): INodeProperties[] {
	const resourceField = getResourceField(resources);
	return [
		...(toolResources ? splitForTools(resourceField, getResourceField(toolResources)) : [resourceField]),
		...resources.flatMap((resource): INodeProperties[] => {
			const operationField = getOperationField(resource);
			const toolResource = toolResources?.find(({ value }) => value === resource.value);
			const isSame = !toolResources || toolResource?.operations.length === resource.operations.length;
			return [
				...(isSame
					? [operationField]
					: splitForTools(operationField, toolResource && getOperationField(toolResource))),
				...resource.operations.flatMap((operation) =>
					getFields(resource, operation).map((field) => ({
						...field,
						displayOptions: {
							...field.displayOptions,
							show: {
								...field.displayOptions?.show,
								resource: [resource.value],
								operation: [operation.value],
							},
						},
					})),
				),
			];
		}),
	];
}
