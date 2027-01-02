<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/wordmark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="public/wordmark-light.svg">
  <img alt="Pocketbook" src="public/wordmark-dark.svg" width="280">
</picture>

### A calm, self-hosted personal finance tracker — with private, local AI insights.

Replace the spreadsheet. Keep your data on your own hardware. Let a local LLM read your month back to you.

[![License: MIT](https://img.shields.io/badge/License-MIT-2A6FDB.svg?style=flat-square)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Self-hosted](https://img.shields.io/badge/Self--hosted-Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](#-quick-start)
[![GitHub stars](https://img.shields.io/github/stars/traejiik/pocketbook?style=flat-square&color=5C8AFA)](https://github.com/traejiik/pocketbook/stargazers)

</div>

---

## What is Pocketbook?

Most finance apps want your bank login, a monthly subscription, and a copy of every transaction you've ever made — on *their* servers. **Pocketbook wants none of that.**

It's a single-user, self-hosted money tracker that replaces a manual budgeting spreadsheet with something fast and easy to trust. You run it on your own homelab, log in with your own credentials, and your financial history never leaves your machine. Every month, a **local Ollama model** reads your numbers and writes you short, plain-English notes about where your money actually went — no cloud, no API keys, no data sold.

<div align="center">

![Dashboard](docs/screenshots/dashboard.png)

</div>

---

## ✨ Highlights

- **🔒 Yours alone** — one owner, claimed once with a setup code. No telemetry, no bank login.
- **🧠 Private AI insights** — up to four notes a month, or one whenever you ask, written by your own Ollama. The app works fine without it.
- **💱 Multi-currency, done right** — HUF, USD, EUR and GBP at daily ECB rates, and honest about amounts it can't convert.
- **🔁 Recurring rules and installments** — they log themselves on the day, and the menu counts down from three days before.
- **🐷 Savings that add up** — every pot with its own progress, and withdrawals that never count as income.
- **↪️ Month carry-over** — each month opens with what the last one left, worked out and never posted.
- **📱 At home on a phone** — install it to the home screen, and log Apple Pay payments with iOS Shortcuts.
- **📥 CSV in and out** — every import is reviewed before anything is saved.
- **💾 Verified backups** — every night, with Discord messages when something needs you.

---

## 📸 A closer look

### Transactions

One month as a statement: what it comes to, how it built up, and every transaction under its date. Filter or search, and the figure follows.

![Transactions](docs/screenshots/transactions.png)

### Quick entry

Press `N` on any page. The amount comes first, and a merchant you always file the same way finds its own category.

![New transaction sheet](docs/screenshots/transaction-sheet.png)

### Recurring

What is left each month, what is due next, your subscriptions, and how far each installment plan has come.

![Recurring](docs/screenshots/recurring.png)

### Savings

A year of saving at a glance, a tile for each pot, and the history behind it.

![Savings](docs/screenshots/savings.png)

### Categories

Opened by type, with what stands out underneath: used most, furthest from usual, the same every month.

![Categories](docs/screenshots/categories.png)

### Insights

The biggest mover, what was behind it, and recommended actions, with the figures drawn beside the words.

![Insights](docs/screenshots/insights.png)

### Settings

Wallet, insights, messages, devices and backups, each on a page of its own.

![Settings](docs/screenshots/settings.png)

### On your phone

<img alt="Dashboard and Recurring on a phone" src="docs/screenshots/phone.png" width="560">

---

## 🚀 Quick start

You need **Docker with Docker Compose**. **Ollama** is optional.

```bash
git clone https://github.com/traejiik/pocketbook.git && cd pocketbook
cp .env.example .env                     # set the address, the secret and the password
docker network create core_net           # once, if you don't have it
docker compose up -d
docker compose logs pocketbook-web       # the [setup] block has your code
```

Open `/setup` at your address, enter the code and create the owner. The code works once, for 30 minutes; anyone who has it can claim the instance, so keep the logs private.

[Configuration](docs/guides/configuration.md) explains every variable, and [Deployment](docs/guides/deploy.md) covers upgrades, backups and recovery.

## 📚 Guides

[Features](docs/guides/features.md) · [Configuration](docs/guides/configuration.md) · [Import and export](docs/guides/import-and-export.md) · [Deployment](docs/guides/deploy.md) · [Releasing](docs/guides/releasing.md) · [Tech stack](docs/README.md#tech-stack)

Local development is [in the deployment guide](docs/guides/deploy.md#local-development). Releases and their changes are [on GitHub](https://github.com/traejiik/pocketbook/releases).

## 📄 License

[MIT](LICENSE) © Pocketbook
