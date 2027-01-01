import {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	jsonParse,
	JsonObject,
	NodeApiError,
	NodeOperationError,
	sleep,
} from 'n8n-workflow';

import { encodePathSegment, getBaseUrl, getCredentialHeaders, getCredentialType } from './transport';

export type QontoContext =
	| IExecuteFunctions
	| IHookFunctions
	| ILoadOptionsFunctions
	| IPollFunctions;

export interface QontoRequest {
	method?: IHttpRequestMethods;
	/** Path below /v2. Encode IDs with encodePathSegment. */
	endpoint: string;
	query?: IDataObject;
	body?: IDataObject | FormData;
	idempotencyKey?: string;
	/** The request only reads data, although it is not a GET request. */
	isReadOnly?: boolean;
	/** Return the body as a file instead of parsing it as JSON. */
	asFile?: boolean;
	/** How long to wait, in minutes, if the user must confirm the request in the Qonto app. */
	approvalMinutes?: number;
	itemIndex?: number;
}

interface QontoError {
	code?: string;
	detail?: string;
	message?: string;
	source?: { pointer?: string; parameter?: string };
}

const MAX_RETRIES = 3;

const SCOPE_HINT =
	'Enable the missing scope for your app in the Qonto Developer Portal, add it to the credential in n8n and connect the account again';

const APPROVAL_HEADER = 'X-Qonto-Sca-Session-Token';

const APPROVAL_HINT =
	'Qonto wants you to confirm this action in the Qonto app on a paired phone. Let the node wait for your approval, or trust the beneficiary if this is a transfer.';

/** How often to ask for the decision of the user. Qonto allows one request per second. */
const APPROVAL_INTERVAL = 2000;

const getStatus = (error: any): number =>
	Number(error?.httpCode ?? error?.response?.status ?? error?.cause?.response?.status);

function getResponse(error: any): any {
	const data = error?.context?.data ?? error?.response?.data ?? error?.cause?.response?.data;
	if (!Buffer.isBuffer(data) && !(data instanceof ArrayBuffer)) return data;
	// The error of a request for a file is not parsed yet
	return jsonParse(Buffer.from(data as ArrayBuffer).toString(), { fallbackValue: undefined });
}

/** The documentation of Qonto does not show where the token is, so look at the likely places. */
function getSessionToken(response: any): string | undefined {
	const errors = Array.isArray(response?.errors) ? response.errors : [];
	const places = [response, response?.meta, ...errors, ...errors.map(({ meta }: any) => meta)];
	return places.find((place) => place?.sca_session_token)?.sca_session_token;
}

/** Turn the error response of Qonto into a message that says what to change. */
function toNodeError(this: QontoContext, error: any, itemIndex?: number): NodeApiError {
	const response = getResponse(error);
	// Some endpoints, such as webhook subscriptions, return a single error without a list
	const single = response?.code || response?.detail || response?.message ? [response] : [];
	const errors: QontoError[] = Array.isArray(response?.errors) ? response.errors : single;
	if (errors.length === 0) {
		return new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
	}

	const details = errors.map(({ code, detail, message, source }) => {
		const field = source?.pointer ?? source?.parameter;
		return `${detail ?? message ?? code}${field ? ` (${field})` : ''}`;
	});
	const codes = [...new Set(errors.map(({ code }) => code).filter(Boolean))].join(', ');
	const description = [
		/scope/i.test(details.join()) && SCOPE_HINT,
		getStatus(error) === 428 && APPROVAL_HINT,
		codes && `Error code: ${codes}`,
		response.trace_id && `Trace ID for Qonto support: ${response.trace_id}`,
	]
		.filter(Boolean)
		.join('. ');
	const nodeError = new NodeApiError(this.getNode(), error as JsonObject, {
		message: `Qonto: ${details.join('; ')}`,
		description,
		httpCode: String(getStatus(error) || ''),
		itemIndex,
	});
	// n8n would replace the description with a "message" field of the response
	nodeError.description = description;
	return nodeError;
}

/**
 * Wait until the user confirms an action in the Qonto app (Strong Customer Authentication).
 * Returns only if the user allowed it. Otherwise the action never takes place.
 */
async function waitForApproval(
	this: QontoContext,
	sessionToken: string,
	minutes: number,
	itemIndex?: number,
): Promise<void> {
	const deadline = Date.now() + minutes * 60 * 1000;
	for (;;) {
		const { result } = await qontoRequest.call(this, {
			endpoint: `sca_sessions/${encodePathSegment(sessionToken)}`,
			itemIndex,
		});
		if (result === 'allow') return;
		if (result !== 'waiting') {
			throw new NodeOperationError(this.getNode(), 'The action was refused in the Qonto app', {
				itemIndex,
				description: 'Qonto did not carry it out.',
			});
		}
		if (Date.now() + APPROVAL_INTERVAL > deadline) {
			throw new NodeOperationError(this.getNode(), 'The action was not approved in time', {
				itemIndex,
				description: `Nobody confirmed it in the Qonto app within ${minutes} minutes. Qonto did not carry it out, and a later approval has no effect.`,
			});
		}
		await sleep(APPROVAL_INTERVAL);
	}
}

/** Send a request to the Qonto API and return the response body. */
export async function qontoRequest(this: QontoContext, request: QontoRequest): Promise<any> {
	const {
		method = 'GET',
		endpoint,
		query = {},
		body,
		idempotencyKey,
		isReadOnly = method === 'GET',
		asFile,
		approvalMinutes = 0,
		itemIndex,
	} = request;
	const credentialType = getCredentialType.call(this);
	const credentials = await this.getCredentials(credentialType);

	const options: IHttpRequestOptions = {
		method,
		url: `${getBaseUrl(credentials)}/${endpoint}`,
		qs: query,
		// Sends { status: ['a', 'b'] } as status[]=a&status[]=b and { filter: { x: 1 } } as filter[x]=1
		arrayFormat: 'brackets',
		headers: getCredentialHeaders(credentials),
	};
	if (idempotencyKey) options.headers!['X-Qonto-Idempotency-Key'] = idempotencyKey;
	if (body !== undefined) options.body = body as IHttpRequestOptions['body'];
	if (asFile) options.encoding = 'arraybuffer';
	else options.json = true;

	// A repeated request must not change anything twice
	const canRetry = isReadOnly || idempotencyKey !== undefined;

	for (let attempt = 0; ; attempt++) {
		try {
			return await this.helpers.httpRequestWithAuthentication.call(this, credentialType, options);
		} catch (error) {
			const sessionToken = getStatus(error) === 428 ? getSessionToken(getResponse(error)) : undefined;
			if (sessionToken && approvalMinutes > 0 && !(APPROVAL_HEADER in options.headers!)) {
				await waitForApproval.call(this, sessionToken, approvalMinutes, itemIndex);
				options.headers![APPROVAL_HEADER] = sessionToken;
				continue;
			}
			if (getStatus(error) !== 429 || !canRetry || attempt >= MAX_RETRIES) {
				throw toNodeError.call(this, error, itemIndex);
			}
			// Qonto sends no Retry-After header and recommends exponential backoff with jitter
			await sleep(1000 * 2 ** attempt + Math.random() * 500);
		}
	}
}

export interface QontoList {
	endpoint: string;
	/** Name of the list in the response, if it differs from the endpoint. */
	key?: string;
	query?: IDataObject;
	/** Search criteria, for lists that Qonto offers as a POST request. */
	search?: IDataObject;
	/** Maximum number of entries. All entries are read if it is omitted. */
	limit?: number;
	itemIndex?: number;
	/** Receives each response, for data that Qonto returns next to the list. */
	onPage?: (response: IDataObject) => void;
}

const MAX_PER_PAGE = 100;

/** Read a list page by page. */
export async function qontoRequestAll(this: QontoContext, list: QontoList): Promise<IDataObject[]> {
	const { endpoint, key = endpoint, query = {}, search, limit = Infinity, itemIndex, onPage } = list;
	const perPage = Math.min(limit, MAX_PER_PAGE);
	const entries: IDataObject[] = [];

	for (let page = 1; ; page++) {
		const pagination = { page, per_page: perPage };
		const response = await qontoRequest.call(this, {
			endpoint,
			itemIndex,
			...(search
				? { method: 'POST', isReadOnly: true, query, body: { ...search, pagination } }
				: { query: { ...query, ...pagination } }),
		});

		const pageEntries = response?.[key];
		if (!Array.isArray(pageEntries)) {
			throw new NodeApiError(this.getNode(), {
				message: `The response of Qonto does not contain the list "${key}"`,
			});
		}

		// Without this check, an ignored page parameter would repeat page 1 forever
		const { meta } = response;
		if (meta?.current_page !== undefined && Number(meta.current_page) !== page) {
			throw new NodeApiError(this.getNode(), {
				message: `Qonto did not return page ${page} of the list`,
			});
		}

		onPage?.(response);
		entries.push(...(pageEntries as IDataObject[]));
		const isLastPage = meta
			? page >= Number(meta.total_pages ?? 0)
			: pageEntries.length < perPage;
		if (isLastPage || entries.length >= limit) return entries.slice(0, limit);
	}
}
