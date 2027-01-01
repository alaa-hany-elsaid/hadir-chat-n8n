import type { IDataObject, IExecuteFunctions, IHttpRequestMethods, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError, UserError } from 'n8n-workflow';
import { randomUUID } from 'crypto';
import { HADIR_BASE } from './sign';

/** Hadir Chat actions on the messaging scope. Payments and transfer messages are not offered. */
export class HadirChat implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Hadir Chat',
		name: 'hadirChat',
		icon: { light: 'file:hadirchat.svg', dark: 'file:hadirchat.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send WhatsApp messages and manage contacts, conversations, deals and tasks in Hadir Chat',
		defaults: { name: 'Hadir Chat' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'hadirChatApi', required: true }],
		properties: [
			{
				displayName: 'Resource', name: 'resource', type: 'options', noDataExpression: true, default: 'message',
				options: [
					{ name: 'Contact', value: 'contact' },
					{ name: 'Conversation', value: 'conversation' },
					{ name: 'Deal', value: 'deal' },
					{ name: 'Message', value: 'message' },
					{ name: 'Task', value: 'task' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'sendMessage',
				displayOptions: { show: { resource: ['message'] } },
				options: [{ name: 'Send', value: 'sendMessage', action: 'Send a message or a whats app template' }],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'upsertContact',
				displayOptions: { show: { resource: ['contact'] } },
				options: [
					{ name: 'Create or Update', value: 'upsertContact', action: 'Create or update a contact' },
					{ name: 'Find', value: 'findContacts', action: 'Find contacts by exact phone or email' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'labels',
				displayOptions: { show: { resource: ['conversation'] } },
				options: [
					{ name: 'Add or Remove Labels', value: 'labels', action: 'Add or remove conversation labels' },
					{ name: 'Assign', value: 'assign', action: 'Assign a conversation' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'createDeal',
				displayOptions: { show: { resource: ['deal'] } },
				options: [{ name: 'Create', value: 'createDeal', action: 'Create a deal' }],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'createTask',
				displayOptions: { show: { resource: ['task'] } },
				options: [{ name: 'Create', value: 'createTask', action: 'Create a task' }],
			},
			// Send message
			{ displayName: 'Conversation Number', name: 'conversationId', type: 'number', default: 0, displayOptions: { show: { operation: ['sendMessage', 'labels', 'assign'] } }, description: 'The conversation\'s number in Hadir Chat. For a WhatsApp number instead, use Inbox ID and To.' },
			{ displayName: 'Inbox ID', name: 'inboxId', type: 'number', default: 0, displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'To (E.164 Phone)', name: 'to', type: 'string', default: '', placeholder: '+9665…', displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'Text', name: 'text', type: 'string', typeOptions: { rows: 3 }, default: '', displayOptions: { show: { operation: ['sendMessage'] } }, description: 'Free text is sent only while the conversation\'s reply window is open; otherwise send a template' },
			{ displayName: 'Template Name', name: 'templateName', type: 'string', default: '', displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'Template Language', name: 'templateLanguage', type: 'string', default: 'ar', displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'Template Parameters (JSON)', name: 'templateParams', type: 'json', default: '{}', displayOptions: { show: { operation: ['sendMessage'] } } },
			{
				displayName: 'Template Variables', name: 'templateVariables', type: 'fixedCollection', typeOptions: { multipleValues: true }, default: {},
				description: "The template's numbered placeholders: 1 → Sara, 2 → 1001",
				displayOptions: { show: { operation: ['sendMessage'] } },
				options: [{ name: 'variable', displayName: 'Variable', values: [
					{ displayName: 'Number', name: 'number', type: 'string', default: '1' },
					{ displayName: 'Value', name: 'value', type: 'string', default: '' },
				] }],
			},
			{ displayName: 'Template Media Link', name: 'templateMediaUrl', type: 'string', default: '', placeholder: 'https://example.com/invoice-1001.pdf',
				description: 'For a template with an image, video or document header: a public https link to the file. A media template needs it.',
				displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'Template File Name', name: 'templateMediaName', type: 'string', default: '', placeholder: 'invoice-1001.pdf',
				description: 'Documents only: the file name the customer sees', displayOptions: { show: { operation: ['sendMessage'] } } },
			{ displayName: 'Fallback to Another Channel', name: 'fallback', type: 'boolean', default: false, displayOptions: { show: { operation: ['sendMessage'] } }, description: 'Whether a failed WhatsApp message goes once on the next channel the merchant chose (when the workspace\'s message fallback is on)' },
			// Contact
			{ displayName: 'Name', name: 'name', type: 'string', default: '', displayOptions: { show: { operation: ['upsertContact'] } } },
			{ displayName: 'Phone (E.164)', name: 'phone', type: 'string', default: '', displayOptions: { show: { operation: ['upsertContact', 'findContacts'] } } },
			{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '', displayOptions: { show: { operation: ['upsertContact', 'findContacts'] } } },
			{ displayName: 'Your ID for the Contact', name: 'identifier', type: 'string', default: '', displayOptions: { show: { operation: ['upsertContact'] } } },
			// Labels
			{ displayName: 'Add Labels', name: 'addLabels', type: 'string', default: '', description: 'Comma-separated label names that exist in the workspace', displayOptions: { show: { operation: ['labels'] } } },
			{ displayName: 'Remove Labels', name: 'removeLabels', type: 'string', default: '', displayOptions: { show: { operation: ['labels'] } } },
			// Assign
			{ displayName: 'Agent ID', name: 'assigneeId', type: 'number', default: 0, description: '0 unassigns', displayOptions: { show: { operation: ['assign'] } } },
			{ displayName: 'Team ID', name: 'teamId', type: 'number', default: 0, description: '0 leaves no team', displayOptions: { show: { operation: ['assign'] } } },
			// Deal and task
			{ displayName: 'Title', name: 'title', type: 'string', default: '', required: true, displayOptions: { show: { operation: ['createDeal', 'createTask'] } } },
			{ displayName: 'Contact ID', name: 'contactId', type: 'number', default: 0, displayOptions: { show: { operation: ['createDeal', 'createTask'] } } },
			{ displayName: 'Value (Minor Units)', name: 'valueMinor', type: 'number', default: 0, description: 'In the currency\'s minor unit (halalas, piasters)', displayOptions: { show: { operation: ['createDeal'] } } },
			{ displayName: 'Currency', name: 'currency', type: 'string', default: '', placeholder: 'SAR', displayOptions: { show: { operation: ['createDeal'] } } },
			{ displayName: 'Due At', name: 'dueAt', type: 'dateTime', default: '', displayOptions: { show: { operation: ['createTask'] } } },
			{ displayName: 'Note', name: 'note', type: 'string', default: '', displayOptions: { show: { operation: ['createTask'] } } },
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			const operation = this.getNodeParameter('operation', i) as string;
			const [method, url, body] = buildRequest(operation, (name, fallback) => this.getNodeParameter(name, i, fallback));
			try {
				const raw = await this.helpers.httpRequestWithAuthentication.call(this, 'hadirChatApi', {
					method, url, baseURL: HADIR_BASE,
					body, headers: method === 'GET' ? {} : { 'Idempotency-Key': `n8n-${randomUUID()}` },
				});
				out.push({ json: typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : (raw as IDataObject ?? {}), pairedItem: { item: i } });
			} catch (error) {
				const refusal = explainRefusal(error);
				if (this.continueOnFail()) {
					out.push({ json: refusal ? { error: refusal.message, code: refusal.code, ...(refusal.retryAfterSeconds ? { retry_after_seconds: refusal.retryAfterSeconds } : {}) } : { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (refusal) {
					throw new NodeOperationError(this.getNode(), refusal.message, { itemIndex: i, description: refusal.description });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [out];
	}
}

type Param = (name: string, fallback?: unknown) => unknown;

export interface Refusal { code: string; message: string; description: string; retryAfterSeconds?: number }

/**
 * API 1.5.0 sending safety (marketing templates), in plain words. 429 marketing_held: WhatsApp held back a
 * marketing message to this person in the last 24 hours; wait the Retry-After (n8n's «Retry On Fail» or a Wait
 * node). 422 opted_out: the customer is on the workspace's marketing opt-out list; retrying cannot help.
 * Other errors are left as n8n shows them. Exported for the tests.
 */
export function explainRefusal(error: unknown): Refusal | undefined {
	const e = (error ?? {}) as { httpCode?: string | number; response?: { status?: number; data?: unknown; headers?: Record<string, unknown> }; cause?: { response?: { status?: number; data?: unknown; headers?: Record<string, unknown> } } };
	const response = e.response ?? e.cause?.response;
	const status = Number(response?.status ?? e.httpCode);
	let body = response?.data as { error?: { code?: string; details?: { retry_after_seconds?: number } } | string; error_code?: string; details?: { retry_after_seconds?: number } } | string | undefined;
	if (typeof body === 'string') {
		try { body = JSON.parse(body); } catch { body = undefined; }
	}
	const b = (body ?? {}) as { error?: { code?: string; details?: { retry_after_seconds?: number } } | string; error_code?: string; details?: { retry_after_seconds?: number } };
	const details = (typeof b.error === 'object' ? b.error?.details : undefined) ?? b.details;
	const code = b.error_code ?? (typeof b.error === 'string' ? b.error : b.error?.code);
	if (status === 429 && code === 'marketing_held') {
		const header = Number(response?.headers?.['retry-after']);
		const wait = [header, Number(details?.retry_after_seconds)].find((n) => Number.isFinite(n) && n > 0);
		return {
			code, retryAfterSeconds: wait,
			message: 'WhatsApp held back a marketing message to this customer in the last 24 hours',
			description: `Try again${wait ? ` in ${wait} seconds` : ' later'}: turn on «Retry On Fail» or add a Wait node. Utility and authentication templates are not affected.`,
		};
	}
	if (status === 422 && code === 'opted_out') {
		return {
			code,
			message: 'This customer opted out of marketing messages',
			description: 'The marketing template was not sent, and retrying will not help. Use a utility template or a text reply instead.',
		};
	}
	return undefined;
}
const clean = (o: IDataObject): IDataObject => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== 0 && v !== undefined && v !== null));
const list = (v: unknown): string[] => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** method, path (relative to the base URL) and body for one operation. Exported for the tests. */
export function buildRequest(operation: string, p: Param): [IHttpRequestMethods, string, IDataObject | undefined] {
	// A missing value (an AI agent that leaves a field out: $fromAI gives undefined) is empty, never the text
	// "undefined" or "null" sent to a customer (0.2.1); a number that is not one is 0, so clean() drops it.
	const str = (name: string, fallback = ''): string => {
		const v = p(name, fallback);
		return v === undefined || v === null ? fallback : String(v);
	};
	const num = (name: string): number => {
		const v = Number(p(name, 0));
		return Number.isFinite(v) ? v : 0;
	};
	switch (operation) {
		case 'sendMessage': {
			const templateName = str('templateName');
			const params = p('templateParams', '{}');
			const text = templateName ? '' : str('text');
			if (!templateName && !text.trim()) throw new UserError('Text or a template is required');
			const body = clean({ conversation_id: num('conversationId'), inbox_id: num('inboxId'), to: str('to'), text });
			if (templateName) {
				const processed = (typeof params === 'string' ? JSON.parse(params || '{}') : params ?? {}) as IDataObject;
				// API 1.5.0: numbered variables (strings) and the header media link; media_type comes from the template.
				const rows = ((p('templateVariables', {}) as IDataObject)?.variable ?? []) as Array<{ number?: unknown; value?: unknown }>;
				const vars: IDataObject = { ...((processed.body as IDataObject) ?? {}) };
				for (const row of rows) {
					const n = String(row?.number ?? '').trim();
					const v = row?.value === undefined || row?.value === null ? '' : String(row.value);
					if (n && v !== '') vars[n] = v;
				}
				if (Object.keys(vars).length) processed.body = vars;
				const mediaUrl = str('templateMediaUrl').trim();
				if (mediaUrl) {
					if (!/^https:\/\/\S+$/i.test(mediaUrl)) throw new UserError('The template media link must be a public https link');
					processed.header = clean({ media_url: mediaUrl, media_name: str('templateMediaName').trim() });
				}
				body.template = { name: templateName, language: str('templateLanguage', 'ar'), processed_params: processed } as IDataObject;
			}
			if (p('fallback', false) === true) body.fallback = true;
			return ['POST', '/messaging/messages', body];
		}
		case 'upsertContact':
			return ['POST', '/messaging/contacts', clean({ name: str('name'), phone: str('phone'), email: str('email'), identifier: str('identifier') })];
		case 'findContacts': {
			// Exact match only (API 1.3.0); the query is part of the signed path.
			const q = new URLSearchParams();
			if (str('phone')) q.set('phone', str('phone'));
			if (str('email')) q.set('email', str('email'));
			return ['GET', `/messaging/contacts?${q.toString()}`, undefined];
		}
		case 'labels':
			return ['POST', `/messaging/conversations/${num('conversationId')}/labels`, { add: list(p('addLabels', '')), remove: list(p('removeLabels', '')) }];
		case 'assign': {
			const assignee = num('assigneeId');
			const team = num('teamId');
			return ['POST', `/messaging/conversations/${num('conversationId')}/assignment`, { assignee_id: assignee || null, team_id: team || null }];
		}
		case 'createDeal':
			return ['POST', '/messaging/deals', clean({ title: str('title'), contact_id: num('contactId'), value_minor: num('valueMinor'), currency: str('currency') })];
		case 'createTask':
			return ['POST', '/messaging/tasks', clean({ title: str('title'), contact_id: num('contactId'), due_at: str('dueAt'), note: str('note') })];
		default:
			throw new UserError(`Unknown operation ${operation}`);
	}
}
