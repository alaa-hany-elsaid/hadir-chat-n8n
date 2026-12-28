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

## بالعربي

عُقد حاضر شات لـ n8n: ابدأ سير العمل من أحداث حاضر شات (رسالة جديدة، محادثة جديدة، إغلاق محادثة وغيرها)، وأرسل رسائل وقوالب
واتساب معتمدة، وأدِر جهات الاتصال والوسوم والإسناد والصفقات والمهام.

**الربط:** من حاضر شات افتح الإعدادات ثم مفاتيح API وأنشئ «مفتاح الأتمتة»، ثم الصقه في بيانات اعتماد Hadir Chat API داخل n8n
واترك Signing Secret فارغًا. المفتاح لا يُرسل إلا إلى عنوان حاضر شات الآمن.

**التثبيت:** في n8n افتح Settings ثم Community Nodes ثم Install واكتب `n8n-nodes-hadir-chat`.

للمزيد: [hadir.chat](https://hadir.chat)

</div>
