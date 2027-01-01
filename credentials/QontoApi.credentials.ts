import {
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';

export class QontoApi implements ICredentialType {
	name = 'qontoApi';
	displayName = 'Qonto API';
	documentationUrl = 'https://docs.qonto.com/guides/authentication/api-key';
	properties: INodeProperties[] = [
		{
			displayName: 'Environment Type',
			name: 'environment',
			type: 'options',
			options: [
				{ name: 'Production', value: 'production' },
				{ name: 'Sandbox', value: 'sandbox' },
			],
			default: 'production',
		},
		{
			displayName: 'Login',
			name: 'login',
			type: 'string',
			default: '',
			description: 'The login under "Integrations and Partnerships > API key" in the Qonto app',
		},
		{
			displayName: 'Secret Key',
			name: 'secretKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
		},
		{
			displayName: 'Staging Token',
			name: 'XQontoStagingToken',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			displayOptions: { show: { environment: ['sandbox'] } },
			description: 'The token from the Authentication page of the Qonto Developer Portal',
		},
	];

	async authenticate(
		credentials: ICredentialDataDecryptedObject,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const { environment, login, secretKey, XQontoStagingToken: stagingToken } = credentials;
		return {
			...requestOptions,
			headers: {
				...requestOptions.headers,
				Authorization: `${login}:${secretKey}`,
				...(environment === 'sandbox' && stagingToken
					? { 'X-Qonto-Staging-Token': stagingToken }
					: {}),
			},
		};
	}

	test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{ $credentials.environment === "sandbox" ? "https://thirdparty-sandbox.staging.qonto.co" : "https://thirdparty.qonto.com" }}',
			url: '/v2/organization',
		},
	};
}
