import { IDataObject, IExecuteFunctions, IHttpRequestMethods, INodeProperties } from 'n8n-workflow';

import { encodePathSegment, qontoRequest, qontoRequestAll } from '../shared';
import { getLimit, returnAllFields } from './fields';
import { readId } from './searchFields';
import { Operation } from './types';

/** Builders for operations that only differ in their texts and their endpoint. */

interface Texts {
	name: string;
	value: string;
	/** Shown in the list of actions, for example "Lock a card". */
	action: string;
	description: string;
	needsOAuth2?: boolean;
	isLockedForAgents?: boolean;
}

interface IdOperation extends Texts {
	idField: INodeProperties;
	method?: IHttpRequestMethods;
	endpoint: (id: string) => string;
	/**
	 * Name of the entry in the response. An empty text returns the whole response. Without a key, the
	 * output only confirms the action.
	 */
	key?: string;
}

/** An operation that needs nothing but the ID of an entry. */
export function idOperation({ idField, method = 'GET', endpoint, key, ...texts }: IdOperation): Operation {
	return {
		...texts,
		fields: [idField],
		async execute(itemIndex) {
			const id = readId(this, idField.name, itemIndex);
			const response = await qontoRequest.call(this, {
				method,
				endpoint: endpoint(encodePathSegment(id)),
				itemIndex,
			});
			if (key !== undefined) return key ? response[key] : response;
			return method === 'DELETE' ? { deleted: true, id } : { success: true, id };
		},
	};
}

interface ListOperation extends Omit<Texts, 'name' | 'value'> {
	endpoint: string;
	query?: IDataObject;
	/** Name of the list in the response. */
	key: string;
}

/** A list that Qonto always returns completely, without pages. */
export function shortListOperation({ endpoint, query, key, ...texts }: ListOperation): Operation {
	return {
		name: 'Get Many',
		value: 'getAll',
		...texts,
		fields: returnAllFields,
		async execute(itemIndex) {
			const response = await qontoRequest.call(this, { endpoint, query, itemIndex });
			return (response[key] as IDataObject[]).slice(0, getLimit.call(this, itemIndex));
		},
	};
}

/** A list without filters that Qonto returns in pages. */
export function pagedListOperation({ endpoint, key, ...texts }: ListOperation): Operation {
	return {
		name: 'Get Many',
		value: 'getAll',
		...texts,
		fields: returnAllFields,
		async execute(itemIndex) {
			return await qontoRequestAll.call(this, {
				endpoint,
				key,
				limit: getLimit.call(this, itemIndex),
				itemIndex,
			});
		},
	};
}

/** Read a text field without surrounding spaces. */
export const readText = (context: IExecuteFunctions, name: string, itemIndex: number): string =>
	String(context.getNodeParameter(name, itemIndex) ?? '').trim();
