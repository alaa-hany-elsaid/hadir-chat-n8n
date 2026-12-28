import type { IDataObject, IHookFunctions, INodeType, INodeTypeDescription, IWebhookFunctions, IWebhookResponseData, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';
import { randomUUID } from 'crypto';
import { HADIR_BASE, verifyWebhook } from '../HadirChat/sign';

/** The v1 events a workflow may start from (OpenAPI EventName). */
export const EVENTS = [
	{ name: 'Conversation Created', value: 'conversation.created' },
	{ name: 'Conversation Resolved', value: 'conversation.resolved' },
	{ name: 'Contact Created', value: 'contact.created' },
	{ name: 'Rating Submitted', value: 'csat.submitted' },
	{ name: 'Deal Stage Changed', value: 'deal.stage_changed' },
	{ name: 'Order Created', value: 'order.created' },
	{ name: 'Order Status Changed', value: 'order.status_changed' },
	{ name: 'Message Sent by Fallback', value: 'message.delivery_fallback' },
	// API 1.3.0
	{ name: 'New Message (No Text)', value: 'message.created' },
	{ name: 'Task Created', value: 'task.created' },
	{ name: 'Task Updated', value: 'task.updated' },
	{ name: 'Task Completed', value: 'task.completed' },
	{ name: 'Appointment Created', value: 'appointment.created' },
	{ name: 'Appointment Updated', value: 'appointment.updated' },
	{ name: 'Appointment Cancelled', value: 'appointment.cancelled' },
];

/**
 * Starts a workflow from a Hadir Chat event. Activating the workflow subscribes
 * its URL (POST /messaging/webhooks); deactivating removes it. Each delivery is
 * checked against the subscription's secret before the workflow runs.
 */
export class HadirChatTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Hadir Chat Trigger',
		name: 'hadirChatTrigger',
		icon: { light: 'file:hadirchat.svg', dark: 'file:hadirchat.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when something happens in Hadir Chat',
		defaults: { name: 'Hadir Chat Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'hadirChatApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			{ displayName: 'Events', name: 'events', type: 'multiOptions', options: EVENTS, default: ['conversation.created'], required: true },
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return Boolean(this.getWorkflowStaticData('node').webhookId);
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const raw = await this.helpers.httpRequestWithAuthentication.call(this, 'hadirChatApi', {
					method: 'POST', baseURL: HADIR_BASE, url: '/messaging/webhooks',
					headers: { 'Idempotency-Key': `n8n-${randomUUID()}` },
					body: { url: this.getNodeWebhookUrl('default'), name: `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 80), events: this.getNodeParameter('events') as string[] },
				});
				const answer = (typeof raw === 'string' ? JSON.parse(raw) : raw) as IDataObject;
				const webhook = (answer.webhook ?? {}) as IDataObject;
				if (!webhook.id || !webhook.secret) return false;
				const data = this.getWorkflowStaticData('node');
				data.webhookId = webhook.id;
				data.secret = webhook.secret;
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (!data.webhookId) return true;
				try {
					await this.helpers.httpRequestWithAuthentication.call(this, 'hadirChatApi', {
						method: 'DELETE', baseURL: HADIR_BASE, url: `/messaging/webhooks/${data.webhookId}`,
					});
				} catch (error) {
					// Already gone on the Hadir side (404) is fine; anything else surfaces.
					if (!String((error as Error).message).includes('404')) throw new NodeApiError(this.getNode(), error as JsonObject);
				}
				delete data.webhookId;
				delete data.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject() as unknown as { rawBody?: Buffer; body: unknown };
		const headers = this.getHeaderData() as IDataObject;
		const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
		const secret = String(this.getWorkflowStaticData('node').secret ?? '');
		if (!verifyWebhook(secret, String(headers['x-hadir-timestamp'] ?? ''), String(headers['x-hadir-signature'] ?? ''), raw)) {
			const res = this.getResponseObject();
			res.status(401).json({ error: 'signature' });
			return { noWebhookResponse: true };
		}

		return { workflowData: [this.helpers.returnJsonArray(JSON.parse(raw) as IDataObject)] };
	}
}
