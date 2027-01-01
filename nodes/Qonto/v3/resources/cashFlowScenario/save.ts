import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { choiceField, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';

export const scenarioField = choiceField('Scenario', 'scenarioId', 'getCashFlowScenarios', {
	required: true,
});

const colorField: INodeProperties = {
	displayName: 'Color',
	name: 'color',
	type: 'options',
	options: [
		{ name: 'Cyan', value: 'SCENARIO_COLOR_CYAN' },
		{ name: 'Green', value: 'SCENARIO_COLOR_GREEN' },
		{ name: 'Light Purple', value: 'SCENARIO_COLOR_PURPLE_LIGHT' },
		{ name: 'Orange', value: 'SCENARIO_COLOR_ORANGE' },
		{ name: 'Peach', value: 'SCENARIO_COLOR_PEACH' },
		{ name: 'Pink', value: 'SCENARIO_COLOR_PINK' },
		{ name: 'Purple', value: 'SCENARIO_COLOR_PURPLE' },
		{ name: 'Red', value: 'SCENARIO_COLOR_RED' },
		{ name: 'Yellow', value: 'SCENARIO_COLOR_YELLOW' },
	],
	default: 'SCENARIO_COLOR_ORANGE',
};

export const create: Operation = {
	name: 'Create',
	value: 'create',
	action: 'Create a cash flow scenario',
	description: 'Create a scenario that starts with a copy of the targets of another one',
	fields: [
		{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '' },
		colorField,
		choiceField('Parent Scenario', 'parentId', 'getCashFlowScenarios', {
			description:
				'The scenario to copy. Qonto uses the main scenario if this is empty. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		}),
	],
	async execute(itemIndex) {
		const { cash_flow_scenario: scenario } = await qontoRequest.call(this, {
			method: 'POST',
			endpoint: 'cash_flow_scenarios',
			body: withoutEmpty({
				name: readText(this, 'name', itemIndex),
				color: readText(this, 'color', itemIndex),
				parent_id: readText(this, 'parentId', itemIndex),
			}),
			itemIndex,
		});
		return scenario;
	},
};

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a cash flow scenario',
	description: 'Change the name or the color of a scenario',
	fields: [
		scenarioField,
		{
			displayName: 'Update Fields',
			name: 'updateFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			options: [colorField, { displayName: 'Name', name: 'name', type: 'string', default: '' }],
		},
	],
	async execute(itemIndex) {
		const changes = withoutEmpty(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}
		const { cash_flow_scenario: scenario } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint: `cash_flow_scenarios/${encodePathSegment(readText(this, 'scenarioId', itemIndex))}`,
			body: changes,
			itemIndex,
		});
		return scenario;
	},
};
