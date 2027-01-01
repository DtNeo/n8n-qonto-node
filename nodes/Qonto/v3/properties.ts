/* eslint-disable n8n-nodes-base/node-param-default-missing -- the rule cannot resolve computed defaults */
import { INodeProperties } from 'n8n-workflow';

import { Resource } from './types';

/** Build the fields of the editor from the resources, so that both always match. */
export function buildProperties(resources: Resource[]): INodeProperties[] {
	return [
		{
			displayName: 'Resource',
			name: 'resource',
			type: 'options',
			noDataExpression: true,
			options: resources.map(({ name, value }) => ({ name, value })),
			default: resources[0].value,
		},
		...resources.flatMap((resource): INodeProperties[] => [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: [resource.value] } },
				options: resource.operations.map(({ name, value, action, description, needsOAuth2 }) => ({
					name,
					value,
					action,
					description: needsOAuth2 ? `${description.replace(/\.$/, '')}. Needs OAuth2.` : description,
				})),
				default: resource.operations[0].value,
			},
			...resource.operations.flatMap((operation) =>
				operation.fields.map((field) => ({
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
		]),
	];
}
