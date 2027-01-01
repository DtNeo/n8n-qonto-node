import { ICredentialType, INodeProperties } from 'n8n-workflow';

/** Enough to read data, manage attachments and receive webhooks. Nothing here can move money. */
const DEFAULT_SCOPES = [
	// Without this scope, Qonto sends no refresh token and the connection ends after one hour
	'offline_access',
	'organization.read',
	'attachment.read',
	'attachment.write',
	'supplier_invoice.read',
	'client_invoices.read',
	'webhook',
];

export class QontoOAuth2Api implements ICredentialType {
	name = 'qontoOAuth2Api';
	extends = ['oAuth2Api'];
	displayName = 'Qonto OAuth2 API';
	documentationUrl = 'https://docs.qonto.com/guides/developer-portal/create-oauth-app';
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
			description: 'Production and sandbox have different client IDs, client secrets and scopes',
		},
		{
			displayName: 'Authorization URL',
			name: 'authUrl',
			type: 'hidden',
			required: true,
			default:
				'={{ $self["environment"] === "sandbox" ? "https://oauth-sandbox.staging.qonto.co/oauth2/auth" : "https://oauth.qonto.com/oauth2/auth" }}',
		},
		{
			displayName: 'Access Token URL',
			name: 'accessTokenUrl',
			type: 'hidden',
			required: true,
			default:
				'={{ $self["environment"] === "sandbox" ? "https://oauth-sandbox.staging.qonto.co/oauth2/token" : "https://oauth.qonto.com/oauth2/token" }}',
		},
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'authorizationCode',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'body',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'string',
			required: true,
			default: DEFAULT_SCOPES.join(' '),
			description:
				'Scopes separated by spaces. Each one must also be enabled for your app in the Qonto Developer Portal. Connect the account again after a change.',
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
		{
			displayName: 'Auth URI Query Parameters',
			name: 'authQueryParameters',
			type: 'hidden',
			default: '',
		},
	];
}
