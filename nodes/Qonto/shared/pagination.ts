import { IDataObject, IExecuteFunctions, IHttpRequestMethods, NodeApiError } from 'n8n-workflow';

import { qontoApiRequest } from './transport';

/**
 * Handles a Qonto listing by returning all items or up to a limit.
 *
 * @param {IDataObject} headers
 * @param {IHttpRequestMethods} method
 * @param {string} endpoint
 * @param {IDataObject} body
 * @param {IDataObject} query
 * @param {number} i
 * @returns {Promise<IDataObject[]>}
 */
export async function handleListing(
	this: IExecuteFunctions,
	headers: IDataObject,
	method: IHttpRequestMethods,
	endpoint: string,
	body: IDataObject = {},
	query: IDataObject = {},
	i: number,
): Promise<IDataObject[]> {
	const returnData: IDataObject[] = [];
	let responseData;

	const returnAll = this.getNodeParameter('returnAll', i) as boolean;
	const limit = this.getNodeParameter('limit', i, 0) as number;

	let page = 1;

	try {
		do {
			// "page" is the documented parameter, "current_page" is what earlier versions sent
			responseData = await qontoApiRequest.call(this, headers, method, endpoint, body, {
				...query,
				page,
				current_page: page,
			});

			if (!responseData[endpoint]) {
				throw new NodeApiError(this.getNode(), {
					message: 'Unexpected API response format',
				});
			}

			// Without this check, an ignored page parameter would repeat page 1 forever
			if (page > 1 && Number(responseData.meta?.current_page) !== page) {
				throw new NodeApiError(this.getNode(), {
					message: `Qonto did not return page ${page} of the list`,
				});
			}

			returnData.push(...responseData[endpoint]);

			if (!returnAll && returnData.length >= limit) {
				return returnData.slice(0, limit);
			}

			page++;
		} while (page <= Number(responseData.meta?.total_pages ?? 0));

		return returnData;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error);
	}
}
