# Sales CRM & HRMS — Project Overview

> A plain-language overview of what the system is, who uses it, what it does, and how the pieces
> fit together. For setup commands, API routes, and coding conventions, see
> `docs/DEVELOPER_MANUAL.md`.

**Last reviewed:** 2026-12-09

---

## 1. At a glance

| | |
|---|---|
| **Product** | Sales CRM & HRMS web application |
| **Purpose** | Run the complete sales cycle and core HR operations from one system |
| **Users** | Sales teams, sales managers, HR/admin staff, and reporting viewers |
| **Type** | Web application — a browser dashboard backed by a REST API |
| **Status** | Active internal application with CRM, finance, and HRMS modules implemented |

---

## 2. What this system is

This is an internal business application that combines two normally separate tools:

- **A Sales CRM** — everything from capturing a lead to closing a deal, sending proposals, and
  collecting invoices.
- **An HRMS** — managing employees, attendance, leave, offer letters, and salary slips.

The goal is a single workspace where a company can track its customers, its revenue pipeline, and
its people, with one login and one set of permissions. Instead of spreadsheets scattered across
teams, the data lives in one database and is visible through one dashboard.

It is a two-part web system:

1. **Dashboard** — the screens people log into (browser-based).
2. **Backend API** — the server that stores and serves all data securely.

There are no desktop or mobile apps.

---

## 3. Who uses it

The system defines four roles, each with a different level of access:

| Role | Typical user | What they can do |
|---|---|---|
| **ADMIN** | System owner / operations lead | Full access to every module and setting |
| **SALES_MANAGER** | Sales team lead | Manage leads, deals, targets, reports, attendance, and the team's work |
| **SALES_EMPLOYEE** | Sales representative | Work leads, tasks, meetings, and their own targets and attendance |
| **REPORT_VIEWER** | Management / analyst | Read-only access to reports |

Access is enforced in two layers: the dashboard hides what a user shouldn't see, and the server
independently verifies every request, so permissions hold even outside the UI.

---

## 4. Feature overview

### 4.1 Sales & CRM

- **Leads** — capture leads manually, import them from spreadsheets, or receive them automatically
  from Facebook Lead Ads. Assign owners, track status, and convert qualified leads into customers.
- **Follow-ups & daily calls** — organized views of the calls and follow-ups due today or overdue.
- **Contacts & customers** — maintain people and companies, linked to their deals and history.
- **Deals pipeline** — move opportunities through configurable stages, track value, and mark deals
  won or lost.
- **Products & services** — a catalog used when building proposals and invoices.
- **Proposals** — create customer proposals with line items and a review/approval workflow before
  they are sent.
- **Tasks, activities & meetings** — keep track of work, log interactions, and schedule meetings.
- **Targets** — set revenue targets and track progress against them.
- **Reports** — overview, lead, deal, and performance reporting with export.
- **Documents** — store project files with version history and downloads.

### 4.2 Finance

- **Invoices** — create invoices with line items, record payments, generate PDFs, and send them by
  email or WhatsApp.
- **Expenses** — log and summarize business expenses.
- **Financial transactions** — cashflow records kept in sync with invoicing and deal outcomes.

### 4.3 HRMS

- **Employees** — employee records with profiles, phone numbers, departments, and designations.
- **Attendance** — daily attendance records, including bulk entry.
- **Leave** — employees apply for leave; managers review it; leave policies define the rules.
- **Offer letters** — generate, review, approve, issue, and track offer letters with their history.
- **Salary slips** — generate salary slips with earnings/deductions, attendance summaries, status
  tracking, and printable output.

### 4.4 Administration & insight

- **Users & permissions** — create users and control exactly what each role can access.
- **Audit logs** — a record of important actions (who did what, and when).
- **Notifications** — in-app alerts for reminders, assignments, and approvals.
- **Settings** — configure email, WhatsApp, and Facebook integrations from inside the app.

---

## 5. How it fits together

At a high level, the system has four layers:

```
┌─────────────────────────────────────────────┐
│  Dashboard (browser)                         │  What users see and click
├─────────────────────────────────────────────┤
│  REST API (secure server)                    │  Checks login + permissions
├─────────────────────────────────────────────┤
│  Business logic (modules)                    │  Rules, workflows, calculations
├─────────────────────────────────────────────┤
│  Database (PostgreSQL)                       │  Where all records are stored
└─────────────────────────────────────────────┘
        plus external services: email (SMTP),
        WhatsApp, and Facebook Lead Ads
```

- Every user action in the dashboard becomes a secure API request.
- The API confirms who the user is and what they are allowed to do before touching data.
- All business records live in a single PostgreSQL database — nothing important is stored only in
  the browser.
- External services handle sending email, WhatsApp messages, and receiving Facebook leads.

---

## 6. Key workflows

### 6.1 Lead-to-cash (sales lifecycle)

```
Lead captured → assigned → qualified → converted to customer
    → deal progresses through pipeline stages
        → proposal created and approved
            → deal marked WON
                → invoice raised → payment received
                    → revenue counted toward targets
```

This is the backbone of the CRM: every stage builds on the previous one, so a lead can be traced all
the way to the revenue it produced.

### 6.2 HR lifecycle

```
Employee onboarded → profile and department set
    → attendance tracked and leave requested/reviewed
        → offer letter generated, approved, and issued
            → salary slip generated from salary + attendance
                → slip reviewed, issued, and marked paid
```

### 6.3 Proposal approval

Proposals move through a controlled review flow — drafted, submitted for approval, approved or sent
back for changes, then sent to the customer. This prevents unapproved pricing from reaching clients.

### 6.4 Invoicing & follow-up

Invoices can be exported as PDFs and delivered by email or WhatsApp, with payments recorded against
them and the relevant financial records updated automatically.

---

## 7. Integrations

| Integration | What it does |
|---|---|
| **Email (SMTP)** | Sends notifications, proposals, and invoices; configurable inside the app |
| **WhatsApp Cloud API** | Shares invoices and alerts through WhatsApp |
| **Facebook Lead Ads** | Automatically pulls new leads from Facebook ad campaigns |
| **PDF generation** | Produces invoice PDFs; offer letters and salary slips are print-ready |
| **Spreadsheets** | Imports and exports data via Excel/CSV files |

---

## 8. Technology at a glance

You don't need these details to understand the product, but they help when discussing the codebase:

- **Dashboard:** React with TypeScript, built with Vite, styled with Tailwind CSS.
- **Backend:** Node.js with Express, written in TypeScript.
- **Database:** PostgreSQL, accessed through Prisma.
- **Security:** JWT-based login with role-based permissions; bcrypt password hashing.
- **Hosting:** Designed to deploy both halves to Vercel (dashboard as a static SPA, backend as a
  serverless function), and the backend can also run as a normal long-lived server.

---

## 9. Current status & known gaps

**Implemented and usable:** CRM (leads through invoices), finance (invoices, payments, expenses),
HRMS (employees, attendance, leave, offer letters, salary slips), RBAC administration, audit logs,
notifications, and email/WhatsApp/Facebook integrations.

**Known limitations (worth knowing before extending the system):**

- No automated test suite — quality is currently verified through builds, linting, and manual tests.
- Login sessions last 7 hours and there is no "refresh token", so users sign in again after expiry.
- Some background reminders only run on a long-lived server, not in the serverless deployment.
- Uploaded files use local disk storage, which is temporary in a serverless environment.
- A few legacy/placeholder pieces exist (e.g., an older payroll table, and company data that is used
  across modules but has no dedicated screen yet).

---

## 10. Where to go next

| If you want to… | Read |
|---|---|
| Understand the product and workflows | this document |
| Set up the project locally | `docs/DEVELOPER_MANUAL.md` → Local setup |
| Learn the API, database, and code structure | `docs/DEVELOPER_MANUAL.md` |
| Understand the user-facing feature flow | `docs/PROJECT_FLOW.md` |
| Understand architecture decisions and rules | `.ai/ARCHITECTURE.md`, `.ai/DECISIONS.md`, `AGENTS.md` |

---

## 11. Glossary

| Term | Meaning |
|---|---|
| **Lead** | A potential customer, not yet qualified |
| **Deal** | A sales opportunity with a value and a pipeline stage |
| **Pipeline stage** | A step in the sales process (e.g., contacted, proposal, won) |
| **Proposal** | A priced offer sent to a customer |
| **Invoice** | A request for payment for delivered work |
| **RBAC** | Role-Based Access Control — permissions assigned to roles |
| **JWT** | A signed token that proves a user is logged in |
| **Soft delete** | Hiding a record instead of permanently removing it, so history is kept |
| **Employee profile** | The HR record attached to a user account |
| **Salary slip** | A payslip showing earnings and deductions for a period |
| **Offer letter** | A formal job offer document for a candidate/employee |

---

*This overview is meant to be shared alongside the technical manual. Environment secrets and
credentials must be shared separately through a secure channel — never inside documentation.*
