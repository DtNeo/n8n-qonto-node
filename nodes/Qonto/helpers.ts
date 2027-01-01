import { randomUUID } from 'crypto';

import {
	IExecuteFunctions,
	IExecuteSingleFunctions,
	ILoadOptionsFunctions,
	IDataObject,
	NodeApiError,
	NodeOperationError,
	IHttpRequestMethods,
	IHttpRequestOptions,
} from 'n8n-workflow';

export function isEmpty(value: IDataObject | null | undefined): boolean {
	return !value || Object.keys(value).length === 0;
}

/**
 * Encode a value for use as a single URL path segment, so that an ID coming from
 * workflow data cannot redirect the request to a different Qonto endpoint.
 */
export function encodePathSegment(value: string): string {
	const segment = String(value ?? '');
	if (segment.trim() === '' || segment === '.' || segment === '..') {
		throw new Error('A valid ID is required to call the Qonto API');
	}
	return encodeURIComponent(segment);
}

/**
 * Convert a date-time with an offset to UTC. Qonto rejected
 * "2027-01-01T00:00:00+01:00" as out of range while it was still 2026 in UTC.
 * Values without an offset are passed on unchanged.
 */
export function toUtcDateTime(value: unknown): string {
	const text = value instanceof Date ? value.toISOString() : String(value);
	return /T.*[+-]\d{2}:?\d{2}$/.test(text) && !isNaN(Date.parse(text))
		? new Date(text).toISOString()
		: text;
}

/**
 * Idempotency keys of the transfers in one execution. Qonto answers a repeated key with the
 * first response without making another transfer, so two items must never share a key.
 */
export class IdempotencyKeys {
	private usage?: Map<string, number>;

	constructor(
		private readonly context: IExecuteFunctions,
		private readonly itemCount: number,
	) {}

	/** The key entered by the user, or a random one if the field is empty. */
	get(itemIndex: number): string {
		const key = this.read(itemIndex);
		if (!key) return randomUUID();

		if ((this.countUsage().get(key) ?? 0) > 1) {
			throw new NodeOperationError(
				this.context.getNode(),
				`The idempotency key "${key}" is used by more than one item`,
				{
					itemIndex,
					description:
						'Qonto would only make the first of these transfers. Use a unique key for each item. No transfer was made for this item.',
				},
			);
		}
		return key;
	}

	private countUsage(): Map<string, number> {
		if (!this.usage) {
			this.usage = new Map();
			for (let i = 0; i < this.itemCount; i++) {
				try {
					const key = this.read(i);
					this.usage.set(key, (this.usage.get(key) ?? 0) + 1);
				} catch {
					// An item with an invalid key fails on its own when it is processed
				}
			}
		}
		return this.usage;
	}

	private read(itemIndex: number): string {
		return String(this.context.getNodeParameter('idempotency_key', itemIndex, '') ?? '').trim();
	}
}

/**
 * Make an API request to Qonto
 *
 * @param {IExecuteFunctions} this
 * @param {IDataObject} headers
 * @param {string} method
 * @param {string} endpoint
 * @param {IDataObject} body
 * @param {IDataObject} query
 * @returns {Promise<any>}
 */
export async function qontoApiRequest(
	this: IExecuteFunctions | IExecuteSingleFunctions | ILoadOptionsFunctions,
	headers: IDataObject,
	method: IHttpRequestMethods,
	endpoint: string,
	body: IDataObject = {},
	query: IDataObject = {},
	isFileUpload: boolean = false,
): Promise<any> {
	const authenticationMethod = this.getNodeParameter('authentication', 0) as string;
	const credentialType = authenticationMethod === 'logKey' ? 'qontoApi' : 'qontoOAuth2Api';
	const credentials = await this.getCredentials(credentialType);

	const baseUrl =
		credentials.environment === 'sandbox'
			? 'https://thirdparty-sandbox.staging.qonto.co/v2'
			: 'https://thirdparty.qonto.com/v2';

	const url = `${baseUrl}/${endpoint}`;

	// Ensure that url is always defined
	if (!url || typeof url !== 'string') {
		throw new NodeApiError(this.getNode(), { message: 'The URL for the API request is invalid.' });
	}

	const options: IHttpRequestOptions = {
		method,
		url, // `url` is now guaranteed to be a string
		qs: query,
		body,
		headers: {
			...headers,
		},
	};

	// Set content type based on upload type  
	if (isFileUpload) {
		// For file uploads, don't set Content-Type, let the request library handle it
		// and keep the body as formData structure
	} else {
		options.headers!['Content-Type'] = 'application/json';
		options.json = true;
	}


	// Let n8n inject the credentials, so that the secret never becomes part of the request options here
	return await this.helpers.httpRequestWithAuthentication.call(this, credentialType, options);
}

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
