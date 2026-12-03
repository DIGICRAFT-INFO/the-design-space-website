# The Design Space: CRM + Website CMS Documentation

Ye document project ko code padhkar likha gaya hai (backend, frontend, models, routes, access control, security). Jahan kuch code me verify nahi ho paya wahan "verify karo" likha hai. Language: simple Hinglish, technical words English me.

- Live website: `https://thedesignspace.in`
- Live API: `https://api.thedesignspace.in` (base path `/api/v1`)
- Code folders: `backend/` (Express + MongoDB) aur `frontend/` (Next.js)
- Document date: 1 December 2026

---

## 1. Contents

1. Project kya hai
2. Tech stack
3. Folder structure
4. Architecture
5. Roles aur Access Control (RBAC)
6. CRM modules (page by page)
7. Business flow (lead se payment tak)
8. Website aur Website CMS
9. API reference
10. Database (collections)
11. Environment variables
12. Local setup, build, deploy
13. Security (kya laga hai)
14. Known issues aur observations (dhyan dene wali baatein)
15. Recent changes
16. Suggested next steps

---

## 2. Project kya hai

The Design Space (Raipur, Chhattisgarh) ek architecture aur interior design studio hai. Ek hi codebase me teen cheezein hain:

| Part | Kaun use karta hai | Kahan hai |
|---|---|---|
| **CRM Dashboard** | Studio ki team (owner, manager, accountant, designer) | `/dashboard/...` |
| **Website CMS** ("Website Interactive CMS") | Manager/owner, ya jise access diya ho | `/dashboard/web-cms/...` |
| **Public Website** | Clients aur visitors | `/`, `/about`, `/services`, `/portfolio`, `/blog` ... |

CRM me client se paise lene tak ka kaam hota hai (enquiry, client, project, proposal, quotation, invoice, payment). Website CMS se public website ka content badalta hai. Dono ka data ek hi MongoDB aur ek hi backend API se chalta hai.

---

## 3. Tech stack

**Backend** (`backend/package.json`, installed versions)

| Cheez | Version / detail |
|---|---|
| Runtime / framework | Node.js, Express 5.2.1 |
| Database | MongoDB (Atlas), Mongoose 9.13.1 |
| Login | JWT (`jsonwebtoken` 9), `bcryptjs` password hash |
| File upload | `multer` 2.5.0, Cloudinary 2.11.0 (`multer-storage-cloudinary` 4.0.0), local disk fallback |
| PDF | `pdfkit` 0.15.2 (quotation, invoice, proposal, portfolio PDF) |
| Email | `nodemailer` 10.6.2 (Gmail App Password) |
| WhatsApp | Meta WhatsApp Business API (axios se) |
| Scheduler | `node-cron` (daily overdue reminder) |
| Rate limit | `express-rate-limit` 8.7.5 |
| Weather widget | OpenWeatherMap (axios) |
| Tests | Jest 29 |

**Frontend** (`frontend/package.json`, installed versions)

| Cheez | Version / detail |
|---|---|
| Framework | Next.js 15.5.29 (App Router, `output: 'standalone'`), React 19.2.4 |
| Styling | Tailwind CSS 4.3.2 |
| Animation | framer-motion 12, lenis (smooth scroll) |
| Data / charts | TanStack Query 5, Recharts 3 |
| Theme | `next-themes` (light/dark) |
| Language | TypeScript 5 |
| Tests | Jest 29 + Testing Library |

---

## 4. Folder structure

```
the-design-space-website-main/
├── CRM_DOCUMENTATION.md         <- ye file
├── backend/
│   ├── server.js                Express app, CORS, headers, route mounting, error handler, cron load
│   ├── routes/                  18 route files (har module ka URL map)
│   ├── controllers/             25 controllers (business logic)
│   ├── models/                  35 Mongoose models
│   ├── middleware/
│   │   ├── permissions.js       is_authenticated, is_owner, is_manager_or_above, is_finance_or_above (+ page access check)
│   │   └── handleUpload.js      multer errors ko 400 me badalta hai
│   ├── services/                invoice/quotation/proposal number + totals, email, WhatsApp, PDF engine, in-app notification
│   ├── tasks/reminder_task.js   daily 9:00 overdue reminder cron
│   ├── lib/cloudinary.js        Cloudinary config + local disk fallback + safeDelete
│   ├── scripts/                 reset_db.js, drop_stale_invoice_index.js, update_terms.js
│   ├── tests/, __api_tests__/   Jest tests + API smoke test
│   ├── public/, uploads/        static files (uploads/ git me nahi jata)
│   └── .env.production.example  production env ka template
└── frontend/
    ├── app/
    │   ├── (auth)/              login, register
    │   ├── (admin)/             layout.tsx (sidebar + access gate) + dashboard/* pages
    │   └── (website)/           public website pages
    ├── components/              dashboard, notifications, services, settings, ui, webcms, website
    ├── services/                API wrappers (authService, clientService, invoiceService, rbacService, webCmsService ...)
    ├── lib/                     access.ts (access rules), config.ts (API URL), media.ts, api.ts ...
    ├── server.js                Hostinger ke liye custom Next server
    └── next.config.js           image domains (localhost, Hostinger, api.thedesignspace.in, Cloudinary)
```

---

## 5. Architecture

```mermaid
flowchart LR
  V[Visitor] -->|thedesignspace.in| FE[Next.js frontend]
  T[Team member] -->|/dashboard| FE
  FE -->|/api/v1/public/*  no login| API[Express API api.thedesignspace.in]
  FE -->|/api/v1/*  Bearer JWT| API
  API --> DB[(MongoDB Atlas)]
  API --> CL[Cloudinary images]
  API --> GM[Gmail SMTP]
  API --> WA[Meta WhatsApp API]
  API --> OW[OpenWeatherMap]
  WA -->|webhook buttons| API
  CRON[node-cron 9:00 daily] --> API
```

Request flow:
1. Browser login karta hai: `POST /api/v1/auth/login/`. Response me `access` (3 ghante), `refresh` (7 din) token aur `user` aata hai. Frontend inhe `localStorage` me rakhta hai (`access`, `refresh`, `user`).
2. Har protected call me header: `Authorization: Bearer <access>`.
3. Backend `is_authenticated` token verify karta hai, user DB se uthata hai aur `is_active` check karta hai. Inactive user ko turant 401 milta hai.
4. Phir role/page access guard chalta hai (section 5 aur 6).
5. Public website `/api/v1/public/*` se bina login ke published content padhti hai.

---

## 6. Roles aur Access Control (RBAC)

### 6.1 Roles

| Role | Aam kaam |
|---|---|
| `owner` | Sab kuch. Access Control me bhi koi rok nahi. |
| `manager` | Almost sab kuch: create/edit/delete, users approve, access dena, website CMS |
| `accountant` | Invoices, payments, reminders |
| `designer` | Clients, services, projects, proposals dekhna/kaam karna (limited) |

Naya user `/register` se banta hai aur `is_active = false` hota hai. Manager/owner approve kare tab hi login chalta hai.

### 6.2 Do layer ka access

1. **Role** (`user.role`): purana, fixed rules.
2. **Page access** (`user.page_access`): Access Control page se tick kiye hue pages. Total **26 keys**.

**CRM pages (13):** `dashboard`, `clients`, `services`, `projects`, `proposals`, `quotations`, `invoices`, `portfolio`, `payments`, `pending_users`, `enquiries`, `history`, `notifications`

**Website CMS pages (13):** `web_cms_overview`, `web_cms_home`, `web_cms_about`, `web_cms_services`, `web_cms_products`, `web_cms_portfolio`, `web_cms_blog`, `web_cms_careers`, `web_cms_leads`, `web_cms_seo`, `web_cms_media`, `web_cms_legal`, `web_cms_settings`

### 6.3 Rule (jo ab lagta hai)

Ek hi rule frontend (`frontend/lib/access.ts`) aur backend (`backend/middleware/permissions.js`) me hai:

| User type | Kya milta hai |
|---|---|
| **Owner** | Hamesha sab pages |
| **Configured user** (admin ne Access Control me Save kiya, `page_access_set = true`) | **Sirf tick kiye hue pages.** Kuch tick nahi to kuch nahi. Role ka koi farak nahi (designer ko CMS tick karo to CMS milega) |
| **Legacy user** (kabhi configure nahi hua) | Purane role defaults |

Legacy role defaults:

| Page key | Roles |
|---|---|
| dashboard, enquiries, history, notifications | sab |
| clients, services, projects, proposals | owner, manager, designer |
| quotations, portfolio, pending_users | owner, manager |
| invoices, payments | owner, manager, accountant |
| web_cms_* | owner, manager |

Access Control list me legacy user ka "Pages" column me **"Role default"** dikhta hai. Jaise hi Save karo, wo configured ho jata hai.

### 6.4 Kahan enforce hota hai

**Frontend** (`frontend/app/(admin)/layout.tsx`, `frontend/app/(admin)/dashboard/page.tsx`)
- Sidebar: sirf allowed links.
- URL gate: allowed nahi to "Access Denied (403)" screen. Sabse lamba matching path jeetta hai (`/dashboard/clients` ko "clients" maana jata hai, "dashboard" nahi).
- Dashboard par KPI cards, chart, activity feed, tables, payment tracker, quick actions: sab `hasAccess(key)` se dikhte hain.
- Agar `/dashboard` ka tick nahi, user pehle allowed page par redirect hota hai.
- Access hatane par: `/rbac/my-access/` har route change aur har 30 second par poll hota hai, sidebar apne aap update hota hai. `is_active = false` ho to turant logout.

**Backend** (`backend/middleware/permissions.js`)
- `is_manager_or_above` aur `is_finance_or_above` ab pehle URL se page key nikalte hain (`required_page_keys`), aur configured user ke liye `page_access` me wo key ho to allow. Owner hamesha pass. Legacy user purane role check par.
- URL se key ka map: `clients` → `clients`/`projects`, `services`, `proposals`, `quotations`, `invoices`, `payments`, `portfolio`, `enquiries`, `web-cms/<segment>` → `web_cms_<segment>`, `auth/manager/*` → `pending_users`, notifications ke email/WhatsApp send → invoice/quotation/proposal key.
- `/web-cms/settings` ko `web_cms_settings` ya `web_cms_legal` dono se allow hota hai (legal text usi endpoint se save hota hai).
- `/web-cms/upload/*` kisi bhi `web_cms_*` key par allow hota hai (shared image/video uploader).

### 6.5 Access Control page (`/dashboard/access-control`)

Sirf owner/manager ko dikhta hai. Actions:
- **New Admin**: naam, email, password (min 8), role, page tick. Turant active.
- **Edit** (pencil): details + password reset + pages.
- **Shield icon**: sirf page permissions.
- **Revoke**: `is_active = false`, `page_access = []`, `page_access_set = true`. User ka agla API call 401 deta hai.
- **Grant back**: dobara active + page list.
- **Delete**: user permanently delete (khud ko nahi).
- Backend ab `page_access` me sirf valid 26 keys save karta hai, baaki ignore.

---

## 7. CRM modules (page by page)

URL ke aage `/dashboard`. "Guard" backend ke role guard hain (page access upar section 6 ke hisaab se alag se lagta hai).

### 7.1 Dashboard (`/dashboard`)
Business ka summary: total invoiced, collected, outstanding, overdue count, clients, active projects, pending quotations, enquiries, last 6 mahine ka invoiced vs collected chart, recent activity, projects/enquiries/proposals/quotations tables, payment tracker, quick actions. Saath me weather widget aur calendar. Data `GET /dashboard/summary/` aur kai list APIs se aata hai. Har block user ke page access ke hisaab se dikhta hai.

### 7.2 Clients (`/dashboard/clients`, `/clients/[id]`)
Client record: naam, email, phone, billing aur site address, GSTIN, city/state/country, `client_type` (local, vendor, corporate, builder, architect, other), `lead_source` (instagram, facebook, google, website, walkin, referral, architect, builder, broker, portal, other). Client detail page par uske projects, proposals, quotations, invoices ek jagah. Create/edit/delete: manager+.

### 7.3 Projects (`/dashboard/projects`)
Client ke under project: naam, `property_type`, `style_category`, `area_sqft`, `budget_range`, start/expected end date, `status` (`active`, `on_hold`, `completed`), notes. In-app notification: project created, status changed.

### 7.4 Services (`/dashboard/services`, `/services/[id]`)
Studio ki **master services** list (Interior Design, Architecture ...). Status `active`/`inactive`. Media upload (image, video, pdf, 10 files tak, 10 MB each) aur clients ko service assign/unassign. Quotation items me service se linkable.

### 7.5 Proposals (`/dashboard/proposals`)
Proposal `PROP-...` number, title, content, `valid_until`, services. **Templates** se banta hai (`proposal_template`). Status: `draft` → `sent` → `accepted` / `rejected`. PDF, email, WhatsApp se bhejna. Create/update: manager+.

### 7.6 Quotations (`/dashboard/quotations`, `/quotations/[id]`)
Sabse important module.
- Number: `QUOTE-<year>-<seq>` (jaise `QUOTE-2026-001`).
- Items: description, category, qty, unit, rate, amount, `sort_order`, optional service image. **Line item library** se items utha sakte ho.
- Discount: `fixed` ya `percentage`.
- GST: CGST + SGST, ya sirf IGST (agar `igst_rate > 0`).
- Status: `draft` → `sent` → `approved` / `rejected`; revise karne par purani `superseded`.
- **Revise**: nayi version banti hai (version +1), purani superseded. **Version history** aur **edit history with diff** (right panel).
- **Copy**, **Approve**, **Send** (email/WhatsApp), PDF.
- WhatsApp message me Approve/Reject buttons aate hain; client ka reply webhook se quotation status badalta hai.
- Create/edit/approve/delete: manager+.

### 7.7 Invoices (`/dashboard/invoices`, `/invoices/generate`)
- Number: `INV-<year>-<seq>`.
- Sirf **approved quotation** se invoice banta hai (`generate`). Direct invoice (`create_direct_invoice`) bhi hai.
- Type: `full`, `advance`, `milestone`, `final`. Milestone me label aur percentage ya fixed amount.
- Duplicate guard: `full` ke liye ek active invoice; `advance`/`final` ke liye type ke hisaab se ek; `milestone` me same label dobara nahi.
- Status: `draft`, `issued`, `partial`, `paid`, `overdue`, `cancelled`.
- Default due date: invoice date + 15 din.
- Actions: PDF, send (email/WhatsApp), mark paid, copy, delete (manager+).
- List/detail/update/send/mark paid: manager ya accountant (finance+). Create/copy/delete: manager+.

### 7.8 Payments (`/dashboard/payments`)
Invoice par payment record: amount, date, `payment_mode` (bank_transfer, cheque, cash, upi, neft, other), reference number, notes. Payment save/delete hone par invoice ka `amount_paid` aur `balance_due` apne aap recalculate hota hai (model hook), aur status partial/paid ho jata hai. Summary: mode wise totals, invoice status wise amounts. In-app notification "payment received".

### 7.9 Portfolio (`/dashboard/portfolio`)
Internal portfolio entry: title, description, CRM `category` (living_room, bedroom, kitchen, bathroom, office, full_home, other), images (20 tak), documents (PDF, 10 tak), optional project link. `status` draft/published. PDF aur send. Website ke liye extra fields: `project_type`, `custom_categories`, `is_featured` (home bento), `is_top_feature`, `sort_order`, `metrics` (location, area, cost/duration). In sab ko `Website CMS → Portfolio` page se control karte hain.

### 7.10 Enquiries (`/dashboard/enquiry`)
Leads. Fields: client name, mobile, email, address, date/time, notes, budget range, `source` (`manual`, `website`), `status` (`new`, `contacted`, `converted`, `lost`). Website contact form se aaye enquiry yahin aate hain (in-app notification "enquiry received").

### 7.11 History (`/dashboard/history`)
Documents aur activity ka history view.

### 7.12 Notifications (`/dashboard/notifications`)
In-app notifications (bell icon bhi). Events: client_created, invoice_created/sent/paid, quotation_created/approved/rejected, payment_received, proposal_created/sent/accepted/rejected, project_created/status_changed, service_created, portfolio_created, enquiry_received, career_application_received, user_created, access_granted/revoked/updated. Read, mark all read, delete, unread count.

### 7.13 Pending Users (`/dashboard/pending-users`)
Naye registrations: approve, reject (delete), deactivate. Key `pending_users`.

### 7.14 Settings (`/dashboard/settings`)
Studio ki settings (read sab login users, write manager+):
- **Tax**: firm GSTIN, default CGST/SGST/IGST, place of supply, SAC code, `gst_enabled`.
- **Bank**: bank name, account number, IFSC, account name, UPI id, UPI QR.
- **Brand**: firm name, address, phone, email, logo, primary color, signature, footer.
- **Numbering**: quote prefix, invoice prefix, yearly reset (dekho Known issues #9).
- **Terms and conditions**.
- **Milestone templates**: label + percentage (invoice milestone ke liye).

### 7.15 Profile (`/dashboard/profile`)
Apna naam, phone, email, avatar (png/jpg/webp), password change.

### 7.16 Access Control (`/dashboard/access-control`)
Section 6.5.

---

## 8. Business flow (lead se payment tak)

```mermaid
flowchart TD
  A[Website contact form / manual lead] --> B[Enquiry: new]
  B --> C[Client banta hai]
  C --> D[Project: active]
  D --> E[Proposal draft -> sent -> accepted]
  E --> F[Quotation draft -> sent]
  F -->|client approve| G[Quotation approved]
  F -->|revise| F2[New version, old superseded]
  G --> H[Invoice: full / advance / milestone / final]
  H --> I[Payment records]
  I --> J[paid]
  H -->|due date nikal gayi| K[overdue + daily reminder]
  K --> I
  J --> L[Portfolio entry -> website]
```

**GST / total ka hisaab** (`quotation_service.recalculate_totals`):
```
subtotal        = sum(items.amount)
discount_amount = percentage ? round2(subtotal * value / 100) : value
taxable_amount  = subtotal - discount_amount
agar igst_rate > 0 : igst = round2(taxable * igst_rate / 100)
nahi to            : cgst = round2(taxable * cgst_rate / 100), sgst = round2(taxable * sgst_rate / 100)
grand_total     = taxable_amount + total_tax
```

**Invoice amount**: milestone/advance me `percentage = milestone_percentage / 100` (full me hamesha 100%). Items quotation se copy hote hain, client aur project ka naam snapshot me save hota hai (baad me naam badle to purane document nahi badalte).

**Daily reminder** (`tasks/reminder_task.js`): har din 9:00 AM (server time) par
1. `due_date` guzar chuke `issued`/`partial` invoices ko `overdue` karta hai.
2. Har `overdue` invoice ke client ko WhatsApp (agar phone ho) aur email (agar email ho) bhejta hai.

---

## 9. Website aur Website CMS

### 9.1 Public pages (`frontend/app/(website)`)
`/` (home), `/about`, `/services`, `/products`, `/portfolio`, `/portfolio/[id]`, `/blog`, `/blog/[slug]`, `/careers`, `/contact`, `/privacy-policy`, `/copyright`, `/sitemap`, plus `sitemap.xml`. Saare dynamic hain (`force-dynamic`), content har baar API se aata hai.

### 9.2 Public API (bina login) `GET /api/v1/public/...`
`home`, `about`, `services`, `products`, `products/:id`, `portfolio`, `portfolio/:id`, `portfolio-categories`, `settings`, `seo`, `blog`, `blog/:slug`, `careers`.
Forms (POST, per IP 20 / 15 minute): `careers/apply` (resume), `enquiry` (CRM enquiry me jata hai), `service-inquiry` (10 attachments tak).

### 9.3 CMS pages (`/dashboard/web-cms/...`)

| Page | Key | Kya control karta hai |
|---|---|---|
| Overview | `web_cms_overview` | Published portfolio/blog count, open jobs, is hafte ke naye leads, recent enquiries/applications/portfolio/blog |
| Home | `web_cms_home` | Hero slides, bento grid, process, about preview, careers banner, section visibility |
| About | `web_cms_about` | Philosophy/story, hero image (4:3), hero slider, studio gallery/video, Who We Are, Mission, Vision, Values, Industries, Team |
| Services | `web_cms_services` | Service packages (cover image 4:3, tier, highlights, publish, featured on home) |
| Products | `web_cms_products` | Designs/products (images, specs, stock, publish) |
| Portfolio | `web_cms_portfolio` | Categories, status, project type, sort order, **Top Features**, home bento feature, metrics |
| Blog | `web_cms_blog` | Posts (slug, cover, tags, draft/published) |
| Careers | `web_cms_careers` | Jobs aur applications |
| Leads | `web_cms_leads` | Contact leads + service inquiries |
| SEO Manager | `web_cms_seo` | Route wise meta title/description/keywords |
| Media Library | `web_cms_media` | Uploaded files browse/delete |
| Legal | `web_cms_legal` | Privacy policy, copyright terms |
| Site Settings | `web_cms_settings` | Contact info, map, social links, footer, default SEO, nav label |

### 9.4 Portfolio ordering (Top Features)
Website par order: **Top Features pehle**, phir `sort_order` (chhota pehle), phir naya pehle. Admin list me bhi isi order me dikhta hai. Top feature tick karne par turant save hota hai. Grid ab row by row (left se right) chalti hai.

### 9.5 Images
- Formats: JPG, PNG, **WebP**, AVIF (CMS upload), file picker me extensions bhi allowed.
- About hero image aur Services cover: **4:3 landscape, 1600 x 1200 px, 500 KB se kam** recommended. Admin me hint dikhta hai.
- Services cover images par `autoTrim`: image ke kinaron ki saaf safed/transparent patti browser me apne aap kat jati hai.
- Image lightbox (double-click): zoom, close, prev/next, dots, swipe (zoom me swipe band).

### 9.6 Design tokens (`frontend/app/globals.css`)
`--ds-bg`, `--ds-bg-alt`, `--ds-ink`, `--ds-ink-soft`, `--ds-border`, **`--ds-gold: #D2AC47`** (light aur dark dono me). Website ke saare gold/hover colors isi variable se aate hain. Homepage par navbar scroll se pehle transparent + white logo/links, scroll ke baad normal.

---

## 10. API reference

Base: `/api/v1`. "Login" = valid Bearer token. "manager+" = owner/manager (ya page access). "finance+" = owner/manager/accountant (ya page access).

| Area | Endpoints | Guard |
|---|---|---|
| **Auth** `/auth` | `POST /login/` (10 per 15 min per IP), `POST /token/refresh/`, `POST /register/`, `GET/PATCH /me/`, `POST /me/change-password/`, `POST/DELETE /me/avatar/`, `POST /logout/`, `GET /users/` | public / login / owner |
| Approval `/auth/manager` | `GET /pending-users/`, `GET /all-users/`, `PUT /approve/:id/`, `DELETE /reject/:id/`, `PUT /deactivate/:id/` | manager+ |
| **RBAC** `/rbac` | `GET /my-access/` (login), `GET /pages/`, `GET/POST /users/`, `GET/PATCH/DELETE /users/:id/`, `POST /users/:id/grant/`, `POST /users/:id/revoke/`, `PATCH /users/:id/page-access/` | manager+ |
| **Dashboard** `/dashboard` | `GET /summary/` | login |
| **Clients** `/clients` | `GET /`, `GET /projects/`, `GET /:pk/`, `GET /:id/projects/`, `GET /:id/projects/:pk/` (login); `POST /`, `PUT/PATCH/DELETE /:pk/`, project create/update/delete | read: login, write: manager+ |
| **Enquiries** `/enquiries` | `GET /`, `GET /:id/` (login); `POST /`, `PATCH/DELETE /:id/` | manager+ for write |
| **Services** `/services` | `GET /`, `GET /:id`, `GET /:id/assignments` (login); create/update/delete, media upload/delete, assign/unassign | manager+ for write |
| **Line items** `/line-items` | `GET /` (login); rest | manager+ |
| **Proposals** `/proposals` | `GET /`, `GET /:pk/`, `GET /:pk/pdf/`, templates read (login); create/update/delete, `PATCH /:pk/status/`, template write | manager+ for write |
| **Quotations** `/quotations` | `GET /`, `GET /:pk/`, `/versions/`, `/history/`, `/pdf/` (login); create, update, delete, `approve`, `send`, `revise`, `copy` | manager+ for write |
| **Invoices** `/invoices` | list/detail/update, `send`, `mark_paid` (finance+); `generate`, create, `copy`, delete (manager+); `GET /:pk/pdf/` (login) | see left |
| **Payments** `/payments` | `GET /` (login); summary, detail, create, update, delete (finance+) | see left |
| **Portfolio** `/portfolio` | `GET /`, `/:id`, `/:id/pdf/` (login); create, update, delete, image/document upload/delete, `send` | manager+ for write |
| **Settings** `/settings` | GET tax/bank/brand/numbering/terms/milestones (login); PUT/POST/PATCH/DELETE | manager+ for write |
| **Notifications** `/notifications` | email/WhatsApp send for invoice, quotation, proposal, reminders; `GET /logs/`; WhatsApp `webhook` GET/POST | finance+ / manager+ ; webhook public |
| **In-app** `/in-app-notifications` | list, unread-count, mark read, mark all read, delete | login |
| **Weather** `/weather` | `GET /`, `GET /default` | login |
| **Public** `/public` | Section 9.2 | none |
| **Web CMS** `/web-cms` | `overview`, `upload/image`, `upload/video`, `home`, `about` (+team/values/industries/sections images), `services`, `products`, `portfolio-categories`, `blog`, `jobs`, `applications`, `leads`, `service-inquiries`, `seo`, `media`, `settings` | manager+ (page key per area) |
| Static | `/uploads/*`, `/public/*` | open (dekho Known issues) |

Error format: auth errors `{ detail }`, baaki zyadatar `{ error }`. Production me 5xx par message generic "Server Error" jata hai.

---

## 11. Database (MongoDB collections)

IDs zyadatar UUID **string** hain (`_id`), ObjectId nahi.

| Collection / model | Key fields |
|---|---|
| `users` (`User`) | email, full_name, password (hash), role, phone, profile_image, is_active, **page_access[]**, **page_access_set**, access_granted_by/at |
| `clients` | full_name, email, phone, billing_address, site_address, gstin, client_type, lead_source, city, state, country |
| `projects` | client, name, property_type, style_category, area_sqft, budget_range, start_date, expected_end_date, status, notes |
| `enquiries` | client_name, mobile_number, email, address, enquiry_date/time, notes, budget_range, source, status, created_by |
| `proposals`, `proposal_templates` | project, template, prop_number, title, content, status, valid_until, services |
| `quotations`, `quotation_items`, `quotation_history` | project, quote_number, version, parent_quotation, status, totals + GST, snapshots; items; history with diff |
| `invoices`, `invoice_items` | project, quotation, invoice_number (unique), invoice_type, dates, status, milestone fields, totals + GST, amount_paid, balance_due |
| `payment_records` | invoice, amount_paid, payment_date, payment_mode, reference_number, notes |
| `master_services`, `service_assignments` | name, description, status, media[]; service, client, assigned_by |
| `line_item_library` | category, name, description, default_rate, unit, is_active |
| `portfolios` | title, category, description, status, images[], documents[], project, project_type, custom_categories, is_featured, is_top_feature, sort_order, metrics |
| `tax_settings`, `bank_details`, `brand_theme`, `document_numbering`, `milestone_templates` | singletons / list (section 7.14) |
| `notification_logs` | channel (whatsapp/email), doc_type, doc_id, recipient, status, error, wa_message_id |
| `in_app_notifications` | user, event_type, title, message, reference_id/type, is_read |
| `token_blacklist` | token, expires_at (**abhi use nahi hota**) |
| Website: `web_home`, `web_about`, `web_settings` | singleton documents |
| Website: `web_service_package`, `web_product`, `web_blog`, `web_career_job`, `web_career_application`, `web_seo`, `web_portfolio_category`, `service_inquiry` | list collections |

```mermaid
erDiagram
  CLIENT ||--o{ PROJECT : has
  PROJECT ||--o{ PROPOSAL : has
  PROJECT ||--o{ QUOTATION : has
  QUOTATION ||--o{ QUOTATION_ITEM : contains
  QUOTATION ||--o{ QUOTATION_HISTORY : logs
  QUOTATION ||--o{ INVOICE : generates
  PROJECT ||--o{ INVOICE : has
  INVOICE ||--o{ INVOICE_ITEM : contains
  INVOICE ||--o{ PAYMENT_RECORD : paid_by
  MASTER_SERVICE ||--o{ SERVICE_ASSIGNMENT : assigned
  CLIENT ||--o{ SERVICE_ASSIGNMENT : receives
  PROJECT ||--o{ PORTFOLIO : showcased_in
  USER ||--o{ IN_APP_NOTIFICATION : gets
```

---

## 12. Environment variables

**Backend** (`backend/.env`, template: `backend/.env.production.example`)

| Variable | Kaam |
|---|---|
| `NODE_ENV` | Production me `production` rakho (error stack aur internal text chhupane ke liye zaroori) |
| `PORT` | Server port (default 5000) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Access aur refresh token ke alag, lambe random secrets |
| `FRONTEND_URL`, `CORS_ORIGIN` | Allowed website origins (comma separated). Code me `thedesignspace.in`, `www`, `api` aur local ports bhi allow hain |
| `BACKEND_URL` | Backend ka public URL (PDF/email links ke liye) |
| `FIRM_NAME` | Email "from" naam |
| `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_VERIFY_TOKEN` | Meta WhatsApp Business API |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | Gmail aur App Password |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image storage. Set na ho to local disk (`uploads/`) use hota hai |
| `WEATHER_API_KEY`, `DEFAULT_WEATHER_CITY` | OpenWeatherMap (default city Mumbai) |
| `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD` | `true` (PDF ke liye PDFKit use hota hai) |

**Frontend** (`frontend/.env.production`)

| Variable | Kaam |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://api.thedesignspace.in/api/v1` (local default `http://localhost:5000/api/v1`) |

Secrets kabhi git me commit mat karo. `.env` dono jagah `.gitignore` me hai.

---

## 13. Local setup, build, deploy

**Backend**
```bash
cd backend
npm install
# .env banao (template: .env.production.example)
npm run dev      # nodemon, http://localhost:5000
npm start        # production: node server.js
npm test         # Jest (3 suites, 28 tests)
```

**Frontend**
```bash
cd frontend
npm install
npm run dev      # http://localhost:3200
npm run build    # production build (+ postbuild: copy standalone static)
npm start        # node server.js (Hostinger custom server)
npx tsc --noEmit # type check
```

**Hostinger deploy (short)**
1. Backend (`api.thedesignspace.in`): files upload, env variables set, `npm install`, start `node server.js`. `package.json` aur `package-lock.json` dono deploy karo.
2. Frontend (`thedesignspace.in`): build, `server.js` se start. `NEXT_PUBLIC_API_BASE_URL` build ke waqt set hona chahiye.
3. Deploy ke baad Hostinger → Security → Vulnerabilities me rescan.

**Scripts** (`backend/scripts`)
- `reset_db.js`: **saare collections drop** karke ek fresh manager account banata hai. Sirf nayi/test DB par chalao. Dekho Known issues #7.
- `drop_stale_invoice_index.js`: purana invoice index hatata hai.
- `update_terms.js`: terms text update.

---

## 14. Security (kya laga hai)

| Cheez | Detail |
|---|---|
| Password | bcrypt hash, minimum 8 characters |
| Login | JWT access 3h, refresh 7d; login par 10 attempts / 15 min / IP |
| Account block | `is_active = false` par agla request 401 |
| Self registration | Owner role nahi ban sakta; manager approval zaroori |
| CORS | Sirf allow-listed origins |
| Public forms | Contact/careers/service-inquiry par 20 / 15 min / IP |
| Headers | `X-Powered-By` band, `X-Content-Type-Options: nosniff`, `Referrer-Policy` |
| Error responses | Production me 5xx par internal message nahi jata, stack null |
| Uploads | File type filters (image/pdf), size limits (images 20 MB, services 10 MB, inquiry 25 MB) |
| RBAC | Backend aur frontend dono par page access (section 6) |
| Dependencies | Backend `npm audit`: 0. Frontend: 2 bache (Next ke andar `postcss`, sirf build time, fix ke liye Next major upgrade chahiye) |
| Auto updates | `backend/.github/dependabot.yml` aur `frontend/.github/dependabot.yml` (weekly grouped PR, security PR turant) |

Hostinger scan ke 75 alerts 14 packages se the (axios, mongoose, multer, nodemailer, cloudinary, express-rate-limit, cross-spawn, proxy-addr, body-parser, follow-redirects, qs, morgan, mongodb, brace-expansion). Sab latest versions par update kiye gaye. Ek `minimatch` 3.1.5 jest ke andar bacha hai (dev only, production me nahi chalta).

---

## 15. Known issues aur observations

Ye code padhkar mile. Sabse zaroori pehle.

| # | Priority | Cheez | Detail aur suggested fix |
|---|---|---|---|
| 1 | **High** | WhatsApp webhook `POST /notifications/whatsapp/webhook/` | Public hai aur Meta ka signature (`X-Hub-Signature-256`) check nahi karta. Koi bhi `approve_quote::<quotation_id>` bhejkar quotation approve/reject kar sakta hai (id UUID hai isliye guess karna mushkil, par id kahin leak ho to khatra). Fix: Meta app secret se HMAC signature verify karo. |
| 2 | **High** | Manager owner ban sakta hai | `/rbac/users` (create/update/delete) par role ki koi limit nahi. Manager `role: owner` de sakta hai (apne par bhi PATCH karke), owner ko revoke/delete bhi kar sakta hai. Fix: sirf owner `owner` role de/badle/hataye; manager apne ya owner ke account par koi change na kare. |
| 3 | Medium | `/uploads` bina login ke khula | Customer attachments (`service_inquiries`), resumes, avatars ke URL pata ho to koi bhi khol sakta hai. Admin links se kholta hai isliye seedha lock nahi kiya. Fix: signed/temporary links ya login wali download API. |
| 4 | Medium | Draft portfolio public | `/public/portfolio` default me draft projects bhi bhejta hai (`published_only=true` na ho to). Admin me likha hai sirf Published dikhte hain. Fix: default me `status: published` filter. |
| 5 | Medium | Read APIs sirf login check karti hain | Clients, projects, quotations, proposals, payments list jaisi `GET` APIs page access check nahi karti (sirf login). Page access se UI band hota hai, par API se data padha ja sakta hai. Fix: in GET routes par bhi page key guard. |
| 6 | Medium | Logout token cancel nahi karta | `POST /logout/` sirf message deta hai, `token_blacklist` model use nahi hota. Access token 3h tak chalta rahta hai (par user inactive ho to 401 milta hai). Tokens `localStorage` me hain (XSS risk). |
| 7 | Medium | `scripts/reset_db.js` me hardcoded email/password | Script me default account ka password likha hai aur ye git me hai. Us password ko turant badlo (agar wahi account live hai), script ko env se credentials lene do. Script saari DB drop karti hai. |
| 8 | Low | Numbering race condition | Invoice/quote number "last number + 1" se banta hai. Do log ek saath banayein to duplicate ho sakta hai (invoice me `unique` index hai to ek fail hoga). |
| 9 | Low | Numbering settings use nahi hoti | Settings me `quote_prefix`, `invoice_prefix`, `reset_yearly` save hote hain, par code me `QUOTE-` aur `INV-<year>-` hardcoded hai. Settings badalne se number nahi badalta. |
| 10 | Low | Daily reminder har din dobara bhejta hai | Jab tak invoice overdue hai, roz 9 baje WhatsApp aur email jata hai (koi limit ya gap nahi). Client ko spam lag sakta hai. |
| 11 | Low | Local disk uploads | Master services media, avatars, settings logo, resumes, inquiry attachments multer `diskStorage` (`uploads/`) me jate hain. Hosting redeploy par ye folder persist hota hai ya nahi, verify karo. Cloudinary sirf CMS images aur kuch uploads ke liye hai. |
| 12 | Low | Repo safai | `frontend/README.md` me git merge conflict markers (`<<<<<<<`) hain. `frontend/` ke root me `MissionVisionSection.tsx` aur `WhoWeAreSection.tsx` ki stray copies hain (asli files `components/website/about/` me). `pdf_engine_service.js` `models/` folder me hai (`services/` me hona chahiye). `express-validator` install hai par kahin use nahi hota. |
| 13 | Info | RBAC ke comments | `rbac_urls.js` comment me "owner only" likha hai, par guard `manager+` hai. |
| 14 | Info | Frontend 2 vulnerabilities | Next ke andar nested `postcss` (build time). Next 16 par jaane par fix hoga, major upgrade hai. |

---

## 16. Recent changes (is working session me)

- Homepage par navbar/logo transparent aur white (scroll ke baad normal).
- About hero image 4:3 + admin me size hint; "Who We Are" aur Mission/Vision ki chhoti gold line hata di.
- Image lightbox fix (zoom, close, arrows, swipe, mobile + desktop).
- Services list me arrow desktop par rotate nahi hota; services cover image auto-trim.
- Portfolio "Top Features" (admin section + website me pehle dikhna) aur row by row grid.
- Access Control poori tarah enforce (frontend + backend), `page_access_set`.
- Website ka gold `--ds-gold: #D2AC47` har jagah ek hi variable se.
- WebP upload, file picker me extensions.
- Backend vulnerabilities 75 se 0, frontend 17 se 2; Dependabot config.
- Security: owner self-register block, public forms rate limit, headers, production error masking.

---

## 17. Suggested next steps (priority order)

1. WhatsApp webhook signature verify karo (#1).
2. RBAC me owner role protect karo (#2).
3. `reset_db.js` ka hardcoded password hatao aur account ka password badlo (#7).
4. Draft portfolio public hone wala behavior decide karo aur fix karo (#4).
5. Important GET APIs par page access guard lagao (#5).
6. `/uploads` ke private files ko signed links se do (#3).
7. Numbering settings ko sach me use karo, aur number generation atomic karo (#8, #9).
8. Overdue reminder me gap/limit lagao (#10).
9. Repo cleanup (#12).
10. Hostinger par deploy ke baad vulnerabilities rescan; Dependabot PRs weekly review.
