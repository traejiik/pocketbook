# Features

What each page does, and how the private insights and iOS Shortcuts work.

## Dashboard

One month at a time. The top is green, or orange when the balance is below zero, and holds the balance and a bar for each of the last six months. Tap a month and the four figures under it follow: income, expenses, net and savings. The cards below show what you spent it on, what is due next, recent activity, total saved and the newest insight.

**The balance carries over.** Each month opens with what the months before it left, worked out from the ledger and never posted as a transaction, so editing an old month never leaves a stale balance. A starting balance in **Settings → Wallet** anchors it to what you held when you began. Any category can be left out of the balance, for transfers or money you will get back, without changing its net.

## Transactions

One month at a time, like a statement: what it comes to, how it built up day by day, and every transaction under its date. Filter by type, category or a search and the figure follows. Search covers the month on the page, by description, category or note. Adding and editing show at once, and roll back cleanly if the server says no.

**Adding one.** Press `N` on any page. The amount comes first, then description, category, date and an optional note. As you type the description, an **auto-file rule** picks the category for you and says so, and a merchant you always file the same way marks its usual category as **Suggested** without choosing it. Picking one yourself always wins. Move a transaction to another category and Pocketbook asks whether to file that merchant there from now on. The question can wait in the bell.

**Paying early.** **Log recurring early** counts a payment as its rule's next one, so the rule skips that date instead of logging it twice.

## Recurring

One page of tiles: what is left each month, the next rule due with the days counting down, the coming 7 or 30 days, subscriptions and savings with their yearly cost, and how far each installment plan has come. Rules repeat weekly, fortnightly, monthly, quarterly, yearly, or every so many weeks, months or years. They log themselves on the day they are due. From three days before, the menu counts down under Recurring.

## Savings

Every savings category is a pot. The page shows the total and how it grew over the last twelve months, a tile for each pot and a month-by-month history. Tap a month or a pot and the page follows. A withdrawal lowers the pot and returns to your balance without ever counting as income. A pot left out of total savings is a jar, for money you set aside to spend.

## Categories

Expenses, Income and Savings open like drawers, each with its last three months and its largest category first. Under them, what stands out: the category you use most, the one furthest from its usual amount by the 10th, the 20th or the end of the month, and what costs the same every month.

## Insights

Each note is three cards: the biggest mover, the largest transaction behind it, and recommended actions, with the figures drawn beside the words. Every note is compared with the same days of the month before. Get up to four a month, step back through earlier ones, or write one now and watch it arrive.

Pocketbook connects to an **existing** Ollama instance — it does not run Ollama itself. Point `PB_OLLAMA_BASE_URL` at your container or machine; Docker passes it into the app as `OLLAMA_BASE_URL`. It is read on the first start; to change it later, see [Configuration](configuration.md#the-ollama-address).

```
PB_OLLAMA_BASE_URL=http://homelab.local:11434
```

Recommended models to pull on your Ollama host: `llama3.1:8b`, `mistral:7b`, `qwen2.5:14b`.

If Ollama is unreachable the app still works — your earlier notes stay, and Insights says so when a new one can't be written. Nothing about your finances ever leaves your network.

## Currencies

HUF, USD, EUR and GBP. Rates come from the European Central Bank once a day, through [frankfurter.dev](https://frankfurter.dev), or you set one by hand. A transaction keeps the rate of the day it was saved. An amount that cannot be converted is left out of a total and counted beside it, never taken as zero.

## The bell

Messages drop from the bell and stay in it for 90 days. Read ones sit in a group of their own. Each can be marked as read or deleted: with a slide to the left on a touch screen, and with the buttons on its row with a mouse or the keyboard.

## iOS Shortcuts (`/api/v1`)

A shortcut can log a transaction from your iPhone, including a Wallet automation that runs after every Apple Pay payment. Create a token in **Settings → Devices** (it is shown once), then send:

```bash
curl -X POST https://pocketbook.example/api/v1/transactions \
  -H "Authorization: Bearer pb_…" -H "Content-Type: application/json" \
  -d '{"clientId":"wallet-2026-12-06T14:03-visa-lidl-3490","amount":"3 490 Ft","merchant":"LIDL","source":"wallet","date":"2026-12-06"}'
```

- `amount` may be a locale string ("3 490 Ft", "€12,50", "$4.99") or a number with `currency`. HUF, EUR, USD and GBP are logged as they are.
- A payment in another currency ("40,00 RON", "40 lei", "249 Kč") is converted to your anchor currency at that day's reference rate and logged. The list shows it like any foreign payment (−40 RON, ≈ 2738 Ft), with a small grey dot for "converted automatically". Your bank's rate differs a little, so it is always marked for review. If there is no rate, or the currency is unclear ("kr", a bare "¥", currencies with three decimals), it is refused with a Discord alert so the payment is not lost silently.
- `clientId` is required and makes retries safe: the same key returns the first row (`200 { duplicate: true }`).
- Every answer, errors included, carries `message`, one line a shortcut can show as its notification ("Logged LIDL, 3490 Ft, under Groceries.", "Not logged: … Add it by hand.").
- The category comes from `categoryId` / `categoryName`, else your auto-file rules, else past filing (marked for review), else **Uncategorised** (marked for review).
- A payment for a recurring rule (same currency after any conversion, matching name, within 3%) is logged as that rule's charge instead of a second row.
- Rows filed on a guess show an amber dot. On Transactions, an alert counts them and **Review** filters to them; edit one to fix its category, or **Mark all reviewed** when the guesses were right.
- `GET /api/v1/categories?type=EXPENSE` lists categories for a picker. Tokens can be revoked at any time; requests are limited to 60 a minute per token.

Step-by-step builds (the Wallet automation, an outbox replay for payments made while Pocketbook was unreachable, and an optional Siri shortcut) are under **Settings → Devices**, in **Set up Shortcuts**. Pocketbook must be reachable from the phone when the shortcut runs; see [Deployment](deploy.md#ios-shortcuts-and-api-tokens).
