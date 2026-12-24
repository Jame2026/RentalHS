# RHMS interface and typography

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [Rules](RULES.md) · [Workflow](WORKFLOW.md) · [Testing](TESTING.md)

## Layout

Use a collapsible sidebar on desktop and a labeled drawer on mobile. Show the selected property, current page, language and account in the header. Keep the primary action visible. On narrow screens, show essential fields in cards and open the full record on demand.

## Shared look

Colors live in [tokens.css](../src/frontend/styles/tokens.css). The sidebar is dark navy with an indigo pill on the open page. Cards are white with a thin border on a light grey page. Statuses use `Badge`: an outlined pill with a light tint, blue for occupied, green for available or active, amber for partial, red for overdue and grey for maintenance. Table headers are 11 px uppercase in English and 12 px in Khmer, set once in [theme.css](../src/frontend/styles/theme.css). Money is right-aligned with tabular numbers, and empty values show "—".

## Typography and language

| Use | Khmer | English | Suggested size |
|---|---|---|---|
| Page headings | Kantumruy Pro SemiBold | Inter SemiBold | 24 px |
| Buttons and labels | Kantumruy Pro SemiBold | Inter SemiBold | 16 px |
| Inputs and body | Kantumruy Pro Regular | Inter Regular | 16 px |
| Tables and notes | Kantumruy Pro Regular | Inter Regular | 14–16 px |

Load approved webfont files locally. Fall back to system sans-serif where Inter is unavailable. Use flexible heights and start with 1.7 line height for Khmer. Check marks above and below text in mixed-script names. Set the page language to km or en.

| Key | km | en |
|---|---|---|
| rooms.title | បន្ទប់ | Rooms |
| tenants.title | អ្នកជួល | Tenants |
| invoices.title | វិក្កយបត្រ | Invoices |
| payments.title | ការទូទាត់ | Payments |

## Billing screen

Use a daisyUI table for line items, an emphasized balance and a labeled Heroicons print button. Show statuses with text and color. Keep payment amount and currency together. Confirm the room, invoice and amount before submission. Provide loading, empty, retry and permission-denied states.

Display dates as DD/MM/YYYY in Phnom Penh time. Support 123 and ១២៣. Preserve phone numbers as text. Use visible focus, associated form labels and inline errors in both themes.

## Print

Hide navigation and controls. Repeat table headings across pages, keep totals together and wait for fonts before producing the PDF. Verify a long Khmer name and a mixed-script address on paper.
