import { IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { toCalendarDate } from '../../../shared';
import { choiceField } from '../../fields';
import { readText } from '../../operations';
import { categoryField } from '../cashFlowCategory/fields';

const mainScenario =
	'Qonto uses the main scenario if this is empty. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.';

export const optionalScenarioField = choiceField('Scenario', 'scenarioId', 'getCashFlowScenarios', {
	description: mainScenario,
});

/** Fields that identify one target. */
export const targetFields: INodeProperties[] = [
	categoryField,
	{
		displayName: 'Month',
		name: 'month',
		type: 'dateTime',
		required: true,
		default: '',
		description: 'Any day in the month of the target',
	},
	optionalScenarioField,
];

/** Year and month of a date in the time zone of the workflow. */
export function toMonth(this: IExecuteFunctions, value: unknown): { year: number; month: number } {
	const [year, month] = toCalendarDate(value, this.getTimezone()).split('-').map(Number);
	return { year, month };
}

export function readTarget(this: IExecuteFunctions, itemIndex: number) {
	const scenarioId = readText(this, 'scenarioId', itemIndex);
	return {
		...(scenarioId && { scenario_id: scenarioId }),
		category_id: readText(this, 'categoryId', itemIndex),
		...toMonth.call(this, this.getNodeParameter('month', itemIndex)),
	};
}
