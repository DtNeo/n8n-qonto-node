# Changelog

## Unreleased

- Version 3 of the node, with transactions, attachments, bank accounts, statements, labels, members, requests, suppliers, supplier invoices, clients, products, client invoices, credit notes, quotes, recurring invoices, invoicing settings, cash flow planning, teams, payment links, payment reminders, cards, insurance contracts, the organization, beneficiaries, and internal, SEPA, recurring and bulk transfers. Transfers to others check the name of the payee and wait for the approval in the Qonto app. Existing workflows stay on version 2.
- Qonto Polling Trigger, which starts a workflow for new or changed transactions, supplier invoices and client invoices, and for new attachments, requests and statements.
- Qonto Trigger, which receives events from Qonto as webhooks and checks their signature. Needs OAuth2.
- OAuth2: a default for the scopes, which keeps the connection alive after one hour, corrected sandbox addresses, the staging token for the sandbox and a guide. Connected credentials keep their scopes. Add `offline_access` and connect again if yours ends after one hour.
- The API key credential is tested when you save it.
- Long lists are read page by page without repeated entries or endless requests.
- All transfer operations use the idempotency key you enter. Before, two of them replaced it with a random key.
- In version 3, a transfer without a key is not made twice if n8n repeats the node because of **Retry On Fail**.
- Items that share an idempotency key cause an error, and no transfer is made for them.
- Filters no longer carry over from one item to the next.
- Date filters with a time zone are converted to UTC.
- n8n adds the credentials to each request, and IDs are encoded before they become part of a URL.
- Node.js 24 is now the lowest supported version, as in n8n itself.
- Development packages are updated. Tests and security checks run on GitHub.
- For contributors, `docker compose up` starts a local n8n with the nodes from the source code, on request with a mocked Qonto API.

## 0.2.0 - 2025-08-14

- List transactions by bank account ID as well as by IBAN.
- Upload files directly to a transaction.
- Corrected several parameter names and updated dependencies.
