import type { ICredentialDataDecryptedObject, ICredentialTestRequest, ICredentialType, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { HADIR_BASE, assertHadirTarget, signRequest, signedPath } from '../nodes/HadirChat/sign';

/**
 * A Hadir Chat API key with the messaging scope, and its signing secret.
 * Every request is signed here, so each node only says what to send.
 * An automation key needs no secret: leave it empty.
 * The key goes only to Hadir Chat's own https API: any other address is refused.
 */
export class HadirChatApi implements ICredentialType {
	name = 'hadirChatApi';

	displayName = 'Hadir Chat API';

	icon = { light: 'file:../nodes/HadirChat/hadirchat.svg', dark: 'file:../nodes/HadirChat/hadirchat.dark.svg' } as const;

	documentationUrl = 'https://hadir.chat/en/integrations/n8n';

	properties: INodeProperties[] = [
		{ displayName: 'API Key', name: 'apiKey', type: 'string', typeOptions: { password: true }, default: '', required: true, placeholder: 'hdr_…' },
		{ displayName: 'Signing Secret', name: 'signingSecret', type: 'string', typeOptions: { password: true }, default: '', description: 'Leave empty with an automation key («مفتاح الأتمتة», API 1.3.0): it needs no signature. Any other messaging key needs its secret.' },
	];

	async authenticate(credentials: ICredentialDataDecryptedObject, requestOptions: IHttpRequestOptions): Promise<IHttpRequestOptions> {
		assertHadirTarget(requestOptions.baseURL ? String(requestOptions.baseURL) : undefined, String(requestOptions.url));
		const baseUrl = HADIR_BASE;
		const method = String(requestOptions.method ?? 'GET').toUpperCase();
		const body = requestOptions.body === undefined || requestOptions.body === null || requestOptions.body === ''
			? ''
			: typeof requestOptions.body === 'string' ? requestOptions.body : JSON.stringify(requestOptions.body);
		const timestamp = Math.floor(Date.now() / 1000).toString();
		const path = signedPath(String(requestOptions.baseURL ?? baseUrl), String(requestOptions.url), requestOptions.qs as Record<string, unknown> | undefined);

		const headers: Record<string, string> = {
			...((requestOptions.headers ?? {}) as Record<string, string>),
			Authorization: `Bearer ${credentials.apiKey}`,
			'Content-Type': 'application/json',
			'User-Agent': 'n8n-nodes-hadir-chat/0.2.0',
		};
		// An automation key (API 1.3.0) is bearer-only; every other key signs.
		if (credentials.signingSecret) {
			headers['X-Hadir-Timestamp'] = timestamp;
			headers['X-Hadir-Signature'] = signRequest(String(credentials.signingSecret), timestamp, method, path, body);
		}
		return { ...requestOptions, body: body === '' ? undefined : body, json: false, headers };
	}

	test: ICredentialTestRequest = {
		request: { baseURL: HADIR_BASE, url: '/messaging/ping', method: 'POST' },
	};
}
