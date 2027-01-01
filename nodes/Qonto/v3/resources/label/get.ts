import { encodePathSegment, qontoRequest } from '../../../shared';
import { idField } from '../../fields';
import { Operation } from '../../types';

export const get: Operation = {
	name: 'Get',
	value: 'get',
	action: 'Get a label',
	description: 'Get a label by its ID',
	fields: [idField('Label ID', 'labelId', 'The UUID of the label')],
	async execute(itemIndex) {
		const id = this.getNodeParameter('labelId', itemIndex) as string;
		const { label } = await qontoRequest.call(this, {
			endpoint: `labels/${encodePathSegment(id)}`,
			itemIndex,
		});
		return label;
	},
};
