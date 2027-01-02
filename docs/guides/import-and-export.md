# Import and export

One-way import from a spreadsheet or a bank's CSV file, and an export that opens in a spreadsheet and imports again.

## Transactions

Under **Settings → Data**, choose a CSV and Pocketbook parses it on the server without writing anything, then opens a review sheet with three tabs. **To sort** asks where rows without a category belong, **Ready** lists what will be imported, and **Skipped** lists duplicates (already in Pocketbook, repeated in the file, or a rule already logged that day) and lines that can't be read, with the reason. You can untick any row or change its category; nothing is saved until you press *Import N transactions*. The commit runs in one database transaction, re-checks duplicates, freezes each row's FX rate and reconciles installment counters.

```csv
date,description,amount,currency,type,category,recurring_rule_name,note
2026-01-05,Salary,450000,HUF,INCOME,Salary,,
2026-01-06,"Spar, Andrássy út",-8900,HUF,EXPENSE,Groceries,,Dinner for four
2026-01-20,Apple Music,-1990,HUF,EXPENSE,Subscriptions,Apple Music,
```

- `date` — ISO 8601 (`YYYY-MM-DD`)
- `amount` — either sign works; the stored sign always comes from `type` (income and withdrawals positive, expense and savings negative)
- `currency` — `HUF`, `USD`, `EUR` or `GBP` (case-insensitive)
- `type` — `INCOME`, `EXPENSE`, `SAVINGS`, or `WITHDRAWAL` (money taken back out of a savings category)
- `category` — a category **name** within that type (case-insensitive; a `WITHDRAWAL` row matches savings categories), or `category_id` with the exact id. Optional: a blank value, or no category column at all, is fine: the review asks. Its **To sort** tab has one card per name the file leaves unresolved, with a category list and a **Create** button (the colour can be changed later on the Categories page). One answer covers every row that used that name, so a file that mentions "Fitness" ten times is one decision, not ten. Rows with **no** category are first filed by your **auto-file rules** (merchant patterns such as `lidl` → Groceries, managed under a category's **Auto-file** section and listed on Settings → Data). Bank noise is ignored when matching: `VISA 1234 LIDL MAGYARORSZAG BP` matches `lidl`. Whatever is still uncategorised gets a card per merchant, with a one-tap button when your past filing suggests a category and a **Remember for next time** switch that saves the choice as a rule when you import.
- `recurring_rule_name` — optional; links the row to a rule by name (an unknown name is flagged, not silently dropped). A plain link never moves the rule's next due date.
- `note` — optional free text, up to 500 characters. A quoted note can span several lines.
- `original_amount`, `original_currency` — what a converted payment was paid in (`40`, `RON`). Written by the export; ignored unless both are usable.
- Quoted fields, commas inside quotes, CRLF endings and Excel's UTF-8 BOM are all handled. Extra columns are ignored. Files are capped at 2 MB / 5 000 rows.

Duplicates are matched on day, description (case-insensitive), amount magnitude, currency and type. The note is not part of the match, so re-importing a file does not add notes to transactions you already have.

## Recurring rules

Under **Settings → Data**, import rules through the same kind of review, or download the active ones as CSV.

```csv
name,amount,currency,cycle,interval,next_due,anchor_day,kind,category,category_id,installment_paid,installment_total,installment_ends_on
Internet,5990,HUF,MONTHLY,3,2027-04-30,31,EXPENSE,Utilities,,,,
Cleaning,8000,HUF,WEEKLY,2,2026-11-16,,EXPENSE,Household,,,,
```

- `cycle` is `WEEKLY`, `MONTHLY`, or `ANNUAL`. Omitted `interval` defaults to 1. Aliases such as `fortnightly` and `quarterly` imply their interval. Weekly intervals range from 1 to 52, monthly from 1 to 12, and annual from 1 to 5.
- Weekly rules use the weekday in `next_due`. Month and year rules take their billing day from that date unless `anchor_day` is present. An explicit 31 preserves billing intent when `next_due` is in a shorter month. A billing-day edit applies after the saved next due date.
- Amount is per charge. The importer skips names matching active rules and resolves categories by ID or by name and kind. The CSV describes active rule configuration. Use a database backup for a complete restore.
- The review previews catch-up before importing. The default is four months. Monthly interval-1 rules log up to the selected number of monthly charges, yearly interval-1 rules can log their latest due charge, and other cadences log occurrences within the selected calendar window. Installments log the explicit paid count. Catch-up charges lock the current FX rate.

A CSV `recurring_rule_name` is a plain link. Use **Log recurring early** in the transaction form to settle a specific upcoming occurrence.

## Export

**Export CSV** is on the Transactions page. On tablet and desktop the button is beside the filters; on phones it is a full-width button under the transaction list. Download this month (the month you are viewing), a date range, or all time. The export uses the import columns, notes included, plus `category_id`, `fx_rate` and `fx_anchor`, so it opens in a spreadsheet and re-imports entirely as duplicates.

## On the first start

A file at `seed/transactions.csv` is imported automatically by the seed on first boot (every new row with a resolved category; the rest are logged). For ad-hoc imports from the shell: `pnpm tsx scripts/csv-import.ts`.
