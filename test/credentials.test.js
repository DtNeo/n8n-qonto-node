const assert = require('node:assert/strict');
const { test } = require('node:test');
const { QontoApi } = require('../dist/credentials/QontoApi.credentials.js');
const { QontoOAuth2Api } = require('../dist/credentials/QontoOAuth2Api.credentials.js');
const { getCredentialHeaders } = require('../dist/nodes/Qonto/shared');

const apiKey = new QontoApi();
const oAuth2 = new QontoOAuth2Api();
const getDefault = (name) => oAuth2.properties.find((property) => property.name === name).default;

/** Evaluate the simple expressions that the credentials use. */
function evaluate(expression, variables) {
	const code = expression.replace(/^=\{\{(.*)\}\}$/s, '$1');
	return new Function(...Object.keys(variables), `return ${code}`)(...Object.values(variables));
}

test('the API key is sent as documented by Qonto', async () => {
	const credentials = { environment: 'production', login: 'acme-1', secretKey: 'secret' };
	const request = { url: 'https://thirdparty.qonto.com/v2/organization', headers: { Accept: '*/*' } };
	assert.deepEqual(await apiKey.authenticate(credentials, request), {
		url: request.url,
		headers: { Accept: '*/*', Authorization: 'acme-1:secret' },
	});
	assert.deepEqual(request.headers, { Accept: '*/*' });
});

test('the staging token is only sent to the sandbox', async () => {
	for (const [environment, expected] of [
		['sandbox', 'token'],
		['production', undefined],
	]) {
		const credentials = { environment, XQontoStagingToken: 'token' };
		const { headers } = await apiKey.authenticate(credentials, { url: '' });
		assert.equal(headers['X-Qonto-Staging-Token'], expected);
		assert.equal(getCredentialHeaders(credentials)['X-Qonto-Staging-Token'], expected);
	}
	assert.deepEqual(getCredentialHeaders({ environment: 'sandbox', XQontoStagingToken: '' }), {});
});

test('the connection test calls the selected environment', () => {
	const { baseURL, url } = apiKey.test.request;
	assert.equal(url, '/v2/organization');
	for (const [environment, host] of [
		['production', 'https://thirdparty.qonto.com'],
		['sandbox', 'https://thirdparty-sandbox.staging.qonto.co'],
	]) {
		assert.equal(evaluate(baseURL, { $credentials: { environment } }), host);
	}
});

test('OAuth2 uses the documented addresses of each environment', () => {
	for (const [environment, host] of [
		['production', 'https://oauth.qonto.com'],
		['sandbox', 'https://oauth-sandbox.staging.qonto.co'],
	]) {
		const $self = { environment };
		assert.equal(evaluate(getDefault('authUrl'), { $self }), `${host}/oauth2/auth`);
		assert.equal(evaluate(getDefault('accessTokenUrl'), { $self }), `${host}/oauth2/token`);
	}
	assert.equal(getDefault('grantType'), 'authorizationCode');
	assert.equal(getDefault('authentication'), 'body');
});

test('the default scopes keep the connection alive and cannot move money', () => {
	const scopes = getDefault('scope').split(' ');
	assert.ok(scopes.includes('offline_access'));
	assert.ok(scopes.includes('organization.read'));
	for (const scope of scopes) {
		assert.doesNotMatch(scope, /^(payment|internal_transfer|request_review|beneficiary)/);
	}
});

test('secrets are password fields', () => {
	for (const { name, typeOptions } of [...apiKey.properties, ...oAuth2.properties]) {
		if (['secretKey', 'XQontoStagingToken'].includes(name)) assert.equal(typeOptions.password, true);
	}
});
