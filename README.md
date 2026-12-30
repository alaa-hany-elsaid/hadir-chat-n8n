# n8n-nodes-hadir-chat

[Hadir Chat](https://hadir.chat) nodes for [n8n](https://n8n.io): start workflows from Hadir Chat events, send WhatsApp
messages and approved templates, and manage contacts, labels, assignment, deals and tasks.

Hadir Chat is a customer-conversations inbox for WhatsApp (official Cloud API), Instagram, Messenger and live chat.

## Installation

In n8n: **Settings → Community Nodes → Install**, then enter `n8n-nodes-hadir-chat`.
See the [n8n community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. In Hadir Chat, open **Settings → API keys** and create an **automation key** («مفتاح الأتمتة»).
2. In n8n, create a **Hadir Chat API** credential and paste the key. Leave **Signing Secret** empty for an automation
   key; a messaging key needs its signing secret.

The key is sent only to Hadir Chat's own https address (`https://app.hadir.chat/api/v1/hadir`); any other address is
refused.

## Operations

**Hadir Chat Trigger** starts a workflow on: New Message, Conversation Created, Conversation Resolved, Contact Created,
Rating Submitted, Deal Stage Changed, Order Created, Order Status Changed, Message Sent by Fallback, Task Created /
Updated / Completed, Appointment Created / Updated / Cancelled. Activating the workflow subscribes it in Hadir Chat;
deactivating removes the subscription. Every delivery's signature is checked before the workflow runs.

**Hadir Chat** node:

| Resource | Operations |
|---|---|
| Message | Send (text while the reply window is open, or an approved WhatsApp template; optional fallback channel) |
| Contact | Create or Update, Find (exact phone or email) |
| Conversation | Add or Remove Labels, Assign (agent and team) |
| Deal | Create |
| Task | Create |

Errors from Hadir Chat are shown on the node; with **Continue On Fail** the item carries the error instead.

### Accounting

With a **Hadir Chat Accounting API** credential (an **accounting** key, read or write, and its signing secret, from
**Settings → API keys**), two more nodes read the accounting systems connected to Hadir Chat (Odoo, ERPNext, Daftra,
Qoyod, Zoho Books):

**Hadir Chat Accounting** node:

| Resource | Operations |
|---|---|
| Connection | List (each connection's system, status and what it offers) |
| Customer | Find (exact phone, email or the system's own ID), Get Balance (per currency, overdue included) |
| Invoice | Get (with its lines), List for Customer (status, since, page) |
| Payment | List for Customer, Record (on an invoice, in minor units; **Odoo and ERPNext only, for now**) |

**Record** needs a write key and your own **Idempotency Key** (for example the bank reference): retrying with the same
key never books a payment twice; a retry answers what the first call answered. The amount is from 1 up to the invoice's open amount: a part payment leaves the rest open, and more than the open amount stops with that amount named.
On Daftra, Qoyod and Zoho Books it stops with a plain error: writes work for Odoo and
ERPNext only, for now.

**Hadir Chat Accounting Trigger** polls one connection's event feed and starts a workflow on: Invoice Created, Invoice
Partly Paid, Invoice Paid, Invoice Overdue, Invoice Cancelled, Payment Recorded, Payment Updated, Payment Cancelled,
Credit Note Created. It remembers the last event it saw: none is repeated, and older events are not replayed when you
activate it (the first poll and a manual run read the newest events in one call, whatever the feed's length). The invoice, payment or credit note is in `data.data`; an e-invoice accepted / rejected event (Odoo and ERPNext with
e-invoicing on) carries `data.data.einvoice`, whose `reason` can be null.

## Example workflows

- **New WhatsApp message → Google Sheets row → reply:** Hadir Chat Trigger (New Message) → Google Sheets (Append Row)
  → Hadir Chat (Message: Send) to the same conversation.
- **Conversation resolved → follow-up task:** Hadir Chat Trigger (Conversation Resolved) → Hadir Chat (Task: Create).
- **New order → label and assign:** Hadir Chat Trigger (Order Created) → Hadir Chat (Conversation: Add or Remove Labels)
  → Hadir Chat (Conversation: Assign).

## Compatibility

Built with the n8n community node CLI for n8n 1.x and later (`n8nNodesApiVersion` 1). No run-time
dependencies.

## Links

- Hadir Chat: https://hadir.chat
- Setup guide: https://hadir.chat/en/integrations/n8n
- License: MIT

---

<div dir="rtl">
