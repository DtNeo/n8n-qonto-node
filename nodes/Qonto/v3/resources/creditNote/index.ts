import { Resource } from '../../types';
import { create } from './create';
import { download } from './download';
import { get } from './get';
import { getAll } from './getAll';
import { send } from './send';

export const creditNote: Resource = {
	name: 'Credit Note',
	value: 'creditNote',
	operations: [
		getAll,
		get,
		create,
		download,
		send,
	],
};
