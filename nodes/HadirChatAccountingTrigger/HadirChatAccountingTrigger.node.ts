import type { IDataObject, INodeExecutionData, INodeType, INodeTypeDescription, IPollFunctions } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { HADIR_BASE } from '../HadirChat/sign';

/** The accounting events a connection's feed carries (GET /accounting/connections/{id}/events). */
export const ACCOUNTING_EVENTS = [
	{ name: 'Credit Note Created', value: 'credit_note.created' },
	// Odoo and ERPNext with e-invoicing on; reason is null when the system gives none. Each new state is a new event id.
	{ name: 'E-Invoice Accepted', value: 'einvoice.accepted' },
	{ name: 'E-Invoice Rejected', value: 'einvoice.rejected' },
	{ name: 'Invoice Cancelled', value: 'invoice.cancelled' },
	{ name: 'Invoice Created', value: 'invoice.created' },
	{ name: 'Invoice Overdue', value: 'invoice.overdue' },
	{ name: 'Invoice Paid', value: 'invoice.paid' },
	{ name: 'Invoice Partly Paid', value: 'invoice.partially_paid' },
	{ name: 'Payment Cancelled', value: 'payment.cancelled' },
	{ name: 'Payment Recorded', value: 'payment.recorded' },
	{ name: 'Payment Updated', value: 'payment.updated' },
];

const PAGE = 100;
const MAX_PAGES = 20;

type Feed = { events?: IDataObject[]; next_after?: string | number | null };

/**
 * Starts a workflow from an accounting event (invoice, payment, credit note) of one connection. Hadir Chat keeps
 * these in a feed, so this trigger polls it: it remembers the last event it saw and never repeats one. The first poll
 * after activating only takes note of where the feed is: older events are not replayed.
 */
export class HadirChatAccountingTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Hadir Chat Accounting Trigger',
		name: 'hadirChatAccountingTrigger',
		icon: { light: 'file:hadirchat.svg', dark: 'file:hadirchat.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts a workflow when an invoice, payment or credit note changes in a connected accounting system',
		defaults: { name: 'Hadir Chat Accounting Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'hadirChatAccountingApi', required: true }],
		properties: [
			{ displayName: 'Connection ID', name: 'connectionId', type: 'number', default: 0, required: true, description: 'From the Hadir Chat Accounting node\'s List Connections' },
			{ displayName: 'Events', name: 'events', type: 'multiOptions', default: ['invoice.paid'], required: true, options: ACCOUNTING_EVENTS },
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const connectionId = Number(this.getNodeParameter('connectionId', 0));
		const wanted = new Set(this.getNodeParameter('events', []) as string[]);
		const state = this.getWorkflowStaticData('node') as { after?: string | number | null };
		const manual = this.getMode() === 'manual';
		const read = async (after: string | number | null | undefined): Promise<Feed> => {
			const q = new URLSearchParams({ limit: String(PAGE) });
			if (after !== undefined && after !== null && after !== '') q.set('after', String(after));
			const raw = await this.helpers.httpRequestWithAuthentication.call(this, 'hadirChatAccountingApi', {
				method: 'GET', baseURL: HADIR_BASE, url: `/accounting/connections/${connectionId}/events?${q.toString()}`,
			});
			return (typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : raw ?? {}) as Feed;
		};
		const { events, after } = await collect(read, manual ? undefined : state.after);
		const matching = events.filter((e) => wanted.has(String(e.event)));
		if (manual) return matching.length ? [[{ json: matching[matching.length - 1] }]] : null;
		const first = state.after === undefined;
		if (after !== undefined) state.after = after;
		if (first || !matching.length) return null;
		return [matching.map((json) => ({ json }))];
	}
}

/** Reads the feed from `after` to its end (at most MAX_PAGES pages). Exported for the tests. */
export async function collect(read: (after: string | number | null | undefined) => Promise<Feed>, after: string | number | null | undefined) {
	const events: IDataObject[] = [];
	let cursor = after;
	for (let page = 0; page < MAX_PAGES; page++) {
		const feed = await read(cursor);
		const got = feed.events ?? [];
		events.push(...got);
		if (feed.next_after === undefined || feed.next_after === null || feed.next_after === cursor) {
			// The end of the feed: the next poll starts after the last event read (ids are evt_<n>), never before it.
			const last = got.length ? String(got[got.length - 1].id ?? '').replace(/^evt_/, '') : '';
			if (last) cursor = /^\d+$/.test(last) ? Number(last) : last;
			break;
		}
		cursor = feed.next_after;
	}
	return { events, after: cursor };
}
