import type { ICredentialDataDecryptedObject, ICredentialTestRequest, ICredentialType, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { HADIR_BASE } from '../nodes/HadirChat/sign';
import { HadirChatApi } from './HadirChatApi.credentials';

/**
 * A Hadir Chat accounting key (read or write) and its signing secret, for the Accounting API: invoices, balances and
 * payments from Odoo, ERPNext, Daftra, Qoyod and Zoho Books. Recording a payment needs a write key and works for Odoo
 * and ERPNext only, for now. Signed exactly like the messaging key, and sent only to Hadir Chat's own https API.
 */
export class HadirChatAccountingApi implements ICredentialType {
	name = 'hadirChatAccountingApi';

	displayName = 'Hadir Chat Accounting API';

	icon = { light: 'file:../nodes/HadirChat/hadirchat.svg', dark: 'file:../nodes/HadirChat/hadirchat.dark.svg' } as const;

	documentationUrl = 'https://hadir.chat/en/developers/accounting';

	properties: INodeProperties[] = [
		{ displayName: 'Accounting Key', name: 'apiKey', type: 'string', typeOptions: { password: true }, default: '', required: true, placeholder: 'hdr_…' },
		{ displayName: 'Signing Secret', name: 'signingSecret', type: 'string', typeOptions: { password: true }, default: '', required: true, description: 'Shown once with the key in Hadir Chat («مفاتيح API»)' },
	];

	async authenticate(credentials: ICredentialDataDecryptedObject, requestOptions: IHttpRequestOptions): Promise<IHttpRequestOptions> {
		return new HadirChatApi().authenticate(credentials, requestOptions);
	}

	test: ICredentialTestRequest = {
		request: { baseURL: HADIR_BASE, url: '/accounting/ping', method: 'POST' },
	};
}
