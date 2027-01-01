import {
	ICredentialDataDecryptedObject,
	IDataObject,
	IExecuteFunctions,
	IExecuteSingleFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	NodeApiError,
} from 'n8n-workflow';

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

/** The credential selected in the "Authentication" field of the node. */
export function getCredentialType(this: {
	getNodeParameter(name: string, index: number): unknown;
}): string {
	return this.getNodeParameter('authentication', 0) === 'logKey' ? 'qontoApi' : 'qontoOAuth2Api';
}

export function getBaseUrl(credentials: ICredentialDataDecryptedObject): string {
	return credentials.environment === 'sandbox'
		? 'https://thirdparty-sandbox.staging.qonto.co/v2'
		: 'https://thirdparty.qonto.com/v2';
}

/**
 * Headers that depend on the credential. The sandbox requires a token on every request, which n8n
 * does not add to OAuth2 requests by itself.
 */
export function getCredentialHeaders(credentials: ICredentialDataDecryptedObject): IDataObject {
	const { environment, XQontoStagingToken: token } = credentials;
	return environment === 'sandbox' && token ? { 'X-Qonto-Staging-Token': token as string } : {};
}

/**
 * Make an API request to Qonto. Used by version 2 of the node.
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
	const credentialType = getCredentialType.call(this);
	const credentials = await this.getCredentials(credentialType);

	const baseUrl = getBaseUrl(credentials);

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
			...getCredentialHeaders(credentials),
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
