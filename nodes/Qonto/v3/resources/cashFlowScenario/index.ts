import { idOperation, shortListOperation } from '../../operations';
import { Resource } from '../../types';
import { create, scenarioField, update } from './save';

export const cashFlowScenario: Resource = {
	name: 'Cash Flow Scenario',
	value: 'cashFlowScenario',
	operations: [
		shortListOperation({
			action: 'Get many cash flow scenarios',
			description: 'Get the scenarios, including the main scenario',
			endpoint: 'cash_flow_scenarios',
			key: 'cash_flow_scenarios',
		}),
		create,
		update,
		idOperation({
			name: 'Delete',
			value: 'delete',
			action: 'Delete a cash flow scenario',
			description: 'Delete a scenario with all of its targets. This is not possible for the main scenario.',
			idField: scenarioField,
			method: 'DELETE',
			endpoint: (id) => `cash_flow_scenarios/${id}`,
		}),
	],
};
