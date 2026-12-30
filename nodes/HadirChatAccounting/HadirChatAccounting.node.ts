import type { IDataObject, IExecuteFunctions, IHttpRequestMethods, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError, UserError } from 'n8n-workflow';
import { randomUUID } from 'crypto';
import { HADIR_BASE } from '../HadirChat/sign';

const ON = (...operation: string[]) => ({ show: { operation } });

/**
 * The Hadir Chat Accounting API on an accounting key: invoices, balances and payments from Odoo, ERPNext, Daftra,
 * Qoyod and Zoho Books. Recording a payment needs a write key and works for Odoo and ERPNext only, for now.
 */
export class HadirChatAccounting implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Hadir Chat Accounting',
		name: 'hadirChatAccounting',
		icon: { light: 'file:hadirchat.svg', dark: 'file:hadirchat.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Invoices, balances and payments from the accounting systems connected to Hadir Chat',
		defaults: { name: 'Hadir Chat Accounting' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'hadirChatAccountingApi', required: true }],
		properties: [
			{
				displayName: 'Resource', name: 'resource', type: 'options', noDataExpression: true, default: 'customer',
				options: [
					{ name: 'Connection', value: 'connection' },
					{ name: 'Customer', value: 'customer' },
					{ name: 'Invoice', value: 'invoice' },
					{ name: 'Payment', value: 'payment' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'listConnections',
				displayOptions: { show: { resource: ['connection'] } },
				options: [{ name: 'List', value: 'listConnections', action: 'List the connected accounting systems' }],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'getBalance',
				displayOptions: { show: { resource: ['customer'] } },
				options: [
					{ name: 'Find', value: 'findAccountingCustomers', action: 'Find customers by exact phone email or system ID' },
					{ name: 'Get Balance', value: 'getBalance', action: 'Get a customer s balance' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'listInvoices',
				displayOptions: { show: { resource: ['invoice'] } },
				options: [
					{ name: 'Get', value: 'getInvoice', action: 'Get an invoice with its lines' },
					{ name: 'List for Customer', value: 'listInvoices', action: 'List a customer s invoices' },
				],
			},
			{
				displayName: 'Operation', name: 'operation', type: 'options', noDataExpression: true, default: 'recordPayment',
				displayOptions: { show: { resource: ['payment'] } },
				options: [
					{ name: 'List for Customer', value: 'listPayments', action: 'List a customer s payments' },
					{ name: 'Record', value: 'recordPayment', action: 'Record a payment on an invoice' },
				],
			},
			{ displayName: 'Connection ID', name: 'connectionId', type: 'number', default: 0, required: true, description: 'From List Connections', displayOptions: ON('findAccountingCustomers', 'getBalance', 'getInvoice', 'listInvoices', 'listPayments', 'recordPayment') },
			{ displayName: 'Find By', name: 'findBy', type: 'options', default: 'phone', options: [{ name: 'Email', value: 'email' }, { name: 'Phone', value: 'phone' }, { name: 'System ID', value: 'external_id' }], displayOptions: ON('findAccountingCustomers') },
			{ displayName: 'Value', name: 'findValue', type: 'string', default: '', required: true, description: 'Exact match only', displayOptions: ON('findAccountingCustomers') },
			{ displayName: 'Customer ID', name: 'customerId', type: 'string', default: '', required: true, description: 'The system\'s own ID, from Find Customers', displayOptions: ON('getBalance', 'listInvoices', 'listPayments') },
			{ displayName: 'Invoice ID', name: 'invoiceId', type: 'string', default: '', required: true, displayOptions: ON('getInvoice', 'recordPayment') },
			{
				displayName: 'Filters', name: 'filters', type: 'collection', placeholder: 'Add Filter', default: {}, displayOptions: ON('listInvoices', 'listPayments'),
				options: [
					{ displayName: 'Page', name: 'page', type: 'number', default: 1, description: '50 invoices a page' },
					{ displayName: 'Since (YYYY-MM-DD)', name: 'since', type: 'string', default: '', placeholder: '2026-12-01' },
					{ displayName: 'Status', name: 'status', type: 'options', default: 'open', options: [{ name: 'Cancelled', value: 'cancelled' }, { name: 'Draft', value: 'draft' }, { name: 'Open', value: 'open' }, { name: 'Overdue', value: 'overdue' }, { name: 'Paid', value: 'paid' }, { name: 'Partly Paid', value: 'partial' }] },
				],
			},
			{ displayName: 'Recording a payment works for Odoo and ERPNext only, for now. Daftra, Qoyod and Zoho Books are read-only.', name: 'writeNotice', type: 'notice', default: '', displayOptions: ON('recordPayment') },
			{ displayName: 'Amount (Minor Units)', name: 'amountMinor', type: 'number', default: 0, required: true, description: 'In the currency\'s smallest unit (halalas, fils, cents): from 1 up to the invoice\'s open amount. A part payment leaves the rest open.', displayOptions: ON('recordPayment') },
			{ displayName: 'Currency', name: 'currency', type: 'string', default: '', required: true, placeholder: 'SAR', description: 'The invoice\'s currency', displayOptions: ON('recordPayment') },
			{ displayName: 'Idempotency Key', name: 'idempotencyKey', type: 'string', default: '', required: true, description: 'Your own ID for this payment (for example the bank reference). Use the same one on a retry: a payment is never booked twice.', displayOptions: ON('recordPayment') },
			{
				displayName: 'Additional Fields', name: 'additionalFields', type: 'collection', placeholder: 'Add Field', default: {}, displayOptions: ON('recordPayment'),
				options: [
					{ displayName: 'Payment Date', name: 'paymentDate', type: 'string', default: '', placeholder: '2026-12-30' },
					{ displayName: 'Reference', name: 'reference', type: 'string', default: '', description: 'The bank\'s own reference for the transfer' },
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			const operation = this.getNodeParameter('operation', i) as string;
			try {
				const [method, url, body] = buildAccountingRequest(operation, (name, fallback) => this.getNodeParameter(name, i, fallback));
				// A payment keeps the caller's own key, so a retried workflow never books it twice.
				const key = operation === 'recordPayment' ? String(this.getNodeParameter('idempotencyKey', i, '')) : `n8n-${randomUUID()}`;
				const raw = await this.helpers.httpRequestWithAuthentication.call(this, 'hadirChatAccountingApi', {
					method, url, baseURL: HADIR_BASE, body, headers: method === 'GET' ? {} : { 'Idempotency-Key': key },
				});
				out.push({ json: typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : (raw as IDataObject ?? {}), pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message, hint: plainAccountingError(error) ?? null }, pairedItem: { item: i } });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i, description: plainAccountingError(error) });
			}
		}

		return [out];
	}
}

type Param = (name: string, fallback?: unknown) => unknown;
const enc = (v: unknown): string => encodeURIComponent(String(v ?? ''));

/**
 * The engine's own id rule (invalid_id), checked before any call: digits for Odoo, Zoho Books, Qoyod and Daftra, an
 * ERPNext document name otherwise; here the union, as a node does not know the system. Exported for the tests.
 */
export function validAccountingId(v: unknown): boolean {
	const s = String(v ?? '').trim();
	if (s.length === 0 || s.length > 140 || /[\\?#%]/.test(s) || [...s].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return false;
	// A "/" only between parts (an ERPNext naming series, SINV/2026/0001): never at an end, no part empty, "." or "..".
	return s.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}
const id = (field: string, v: unknown): string => {
	if (!validAccountingId(v)) throw new UserError(`${field}: that ID is not one this accounting system uses. Odoo, Zoho Books, Qoyod and Daftra IDs are digits; ERPNext uses the document name.`);
	return enc(String(v).trim());
};
const qs = (o: Record<string, unknown>): string => {
	const q = new URLSearchParams();
	for (const [k, v] of Object.entries(o)) if (v !== '' && v !== undefined && v !== null && v !== 0) q.set(k, String(v));
	const s = q.toString();
	return s ? `?${s}` : '';
};

/** method, path (relative to the base URL) and body for one Accounting API operation. Exported for the tests. */
export function buildAccountingRequest(operation: string, p: Param): [IHttpRequestMethods, string, IDataObject | undefined] {
	const conn = `/accounting/connections/${Number(p('connectionId', 0))}`;
	switch (operation) {
		case 'listConnections':
			return ['GET', '/accounting/connections', undefined];
		case 'findAccountingCustomers':
			return ['GET', `${conn}/customers${qs({ [String(p('findBy', 'phone'))]: String(p('findValue', '')) })}`, undefined];
		case 'getBalance':
			return ['GET', `${conn}/customers/${id('Customer ID', p('customerId', ''))}/balance`, undefined];
		case 'listInvoices': {
			const f = (p('filters', {}) ?? {}) as IDataObject;
			return ['GET', `${conn}/customers/${id('Customer ID', p('customerId', ''))}/invoices${qs({ status: f.status, since: f.since, page: Number(f.page ?? 1) > 1 ? f.page : '' })}`, undefined];
		}
		case 'listPayments': {
			const f = (p('filters', {}) ?? {}) as IDataObject;
			return ['GET', `${conn}/customers/${id('Customer ID', p('customerId', ''))}/payments${qs({ since: f.since })}`, undefined];
		}
		case 'getInvoice':
			return ['GET', `${conn}/invoices/${id('Invoice ID', p('invoiceId', ''))}`, undefined];
		case 'recordPayment': {
			if (!String(p('idempotencyKey', ''))) throw new UserError('Record Payment needs an Idempotency Key: your own ID for this payment, reused on a retry.');
			const extra = (p('additionalFields', {}) ?? {}) as IDataObject;
			const body: IDataObject = { amount_minor: Number(p('amountMinor', 0)), currency: String(p('currency', '')).toUpperCase() };
			if (extra.paymentDate) body.payment_date = String(extra.paymentDate);
			if (extra.reference) body.reference = String(extra.reference);
			return ['POST', `${conn}/invoices/${id('Invoice ID', p('invoiceId', ''))}/payments`, body];
		}
		default:
			throw new UserError(`Unknown operation ${operation}`);
	}
}

/** A plain sentence for the Accounting API's own refusals; undefined keeps n8n's message. Exported for the tests. */
export function plainAccountingError(error: unknown): string | undefined {
	const e = error as { cause?: unknown; description?: unknown; message?: unknown } | undefined;
	const text = `${JSON.stringify(e?.cause ?? '')} ${String(e?.description ?? '')} ${String(e?.message ?? '')}`;
	if (text.includes('write_not_supported')) return 'Recording a payment works for Odoo and ERPNext only, for now. Daftra, Qoyod and Zoho Books are read-only.';
	const reason = /"reason"\s*:\s*"([a-z_]{1,40})"/.exec(text)?.[1];
	if (text.includes('amount_exceeds_due')) {
		const due = /"amount_due"\s*:\s*\{[^}]*"amount"\s*:\s*"([0-9.]+)"[^}]*\}/.exec(text)?.[1];
		const cur = /"amount_due"\s*:\s*\{[^}]*"currency"\s*:\s*"([A-Z]{3})"/.exec(text)?.[1];
		return `The amount is more than the invoice's open amount${due ? ` (${due}${cur ? ` ${cur}` : ''})` : ''}: record at most that. Nothing was written.`;
	}
	if (text.includes('payment_refused')) return `The accounting system refused the payment; nothing was written.${reason ? ` Reason: ${reason}.` : ''}`;
	if (text.includes('idempotency_mismatch')) return 'This Idempotency Key was already used for a different payment. Use a new key for a new payment, and the same key only to retry the same one.';
	if (text.includes('invalid_id')) return 'That ID is not one this accounting system uses. Odoo, Zoho Books, Qoyod and Daftra IDs are digits; ERPNext uses the document name.';
	if (text.includes('system_unavailable')) return 'The accounting system did not answer in time; the payment may have been written. Retry with the same Idempotency Key.';
	if (text.includes('idempotency_key_required')) return 'Record Payment needs an Idempotency Key.';
	if (text.includes('connection_unavailable')) return 'The accounting connection needs reconnecting in Hadir Chat.';
	if (text.includes('not_supported')) return 'This accounting system does not offer that. List Connections shows what each one can do.';
	return undefined;
}
