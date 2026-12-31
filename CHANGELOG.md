# Changelog

## 0.2.0 (2026-12-31)

- Hadir Chat Accounting node (accounting key): list connections, find customers, balance, invoices, payments, and
  record a payment on an invoice (writes work for Odoo and ERPNext only, for now; a plain error for the others).
- Hadir Chat Accounting Trigger: polls a connection's accounting events (invoice created / partly paid / paid /
  overdue / cancelled, payment recorded / updated / cancelled, credit note created), never repeating one.
- New credential: Hadir Chat Accounting API.

## 0.1.0

- Hadir Chat node: send a message or an approved WhatsApp template (with fallback), create or update a contact,
  find contacts by exact phone or email, add or remove labels, assign a conversation, create a deal, create a task.
- Hadir Chat Trigger: new message, new conversation, conversation resolved and the other Hadir Chat events,
  subscribed on activation, every delivery's signature verified.
- Credentials: the automation key from Hadir Chat settings (bearer only), or a messaging key with its signing secret.
  The key is sent only to Hadir Chat's own https address.
