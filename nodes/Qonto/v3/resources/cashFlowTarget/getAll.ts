import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { choiceField, filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { Operation } from '../../types';
import { optionalScenarioField, toMonth } from './fields';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many cash flow targets',
	description: 'Get the expected amounts for each category and month',
	fields: [
		...returnAllFields,
		filtersField([
			choiceField('Category', 'categoryId', 'getCashFlowCategories'),
			{
				displayName: 'From Month',
				name: 'from',
				type: 'dateTime',
				default: '',
				description: 'Qonto returns the current month and the next year if no month is set',
			},
			optionalScenarioField,
			{ displayName: 'To Month', name: 'to', type: 'dateTime', default: '' },
		]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		const from = filters.from ? toMonth.call(this, filters.from) : undefined;
		const to = filters.to ? toMonth.call(this, filters.to) : undefined;
		return await qontoRequestAll.call(this, {
			endpoint: 'cash_flow_targets',
			query: withoutEmpty({
				scenario_id: filters.scenarioId,
				category_id: filters.categoryId,
				from_year: from?.year,
				from_month: from?.month,
				to_year: to?.year,
				to_month: to?.month,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
