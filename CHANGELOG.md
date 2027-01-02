# Changelog

## 0.3.0 (2027-01-02)

For Hadir's API 1.5.0.
- Send Message: **Template Variables** (number → value), and for an image, video or document template a **Template Media Link** (public https) and **Template File Name**.
- Plain refusals: `429 marketing_held` (WhatsApp held back a marketing message to this person in the last 24 hours; wait and retry) and `422 opted_out` (the customer is on the marketing opt-out list; retrying does not help).

## 0.2.1 (2027-01-01)

- Hadir Chat node: a field left empty, for example by an AI agent that leaves it out, is no longer sent as the text
  "undefined" (or "null"). Send Message without text or a template now fails with "Text or a template is required",
  so the agent sees it and retries. A number that is not one is dropped.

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
