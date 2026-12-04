# CCTV Bill: quotations & invoices on your phone

A mobile web app for making CCTV quotations and invoices on site.

- Pick cameras from your price list, or add custom items (installation, cable, labour).
- Your **cost and profit** show only to you. They never appear on the printout, PDF or WhatsApp message.
- Save as a **quotation**, then turn it into an **invoice** with one tap.
- Print or save as PDF (A4), send by WhatsApp, or copy the text.
- See history, mark bills as paid, and check this month's sales and profit.

It is free to run: **Supabase** (free plan) stores the data and handles logins, and **Netlify** (free plan) hosts the website.

---

## Setup (one time, about 30 minutes)

You need free accounts on **supabase.com**, **github.com** and **netlify.com**.
You can sign up for all three with the same Google account.

### 1) Create the Supabase project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Name: `cctv-bill`. Make a strong **Database password** and save it somewhere safe.
3. Region: **South Asia (Mumbai)** (closest to Sri Lanka). Click **Create new project**.
4. Wait 1–2 minutes until the project is ready.

### 2) Run the SQL (creates the tables and your product list)

1. In the left menu, open **SQL Editor** → **New query**.
2. Open the file `supabase/migrations/20261203000000_init.sql` from this folder, copy **everything**, paste it into the editor and click **Run**.
   You should see "Success. No rows returned".
3. Click **New query** again. Copy everything from `supabase/seed.sql`, paste it and click **Run**.
   This adds the default product list (38 items, with your cost and sell prices).

Both files are safe to run again later. They won't make duplicates.

### 3) Create your login user

1. Left menu → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Type your email and a password. Tick **Auto Confirm User**. Click **Create user**.
3. **Important: stop strangers signing up.** Go to **Authentication** → **Sign In / Providers** (on older dashboards: **Providers** → **Email**). Turn **OFF** "Allow new users to sign up" and click **Save**.

For a worker, add another user the same way. **Each login has its own separate bills, customers and price list.** A worker cannot see your bills and you cannot see theirs. A new user gets the default product list automatically.

### 4) Copy your two keys

Left menu → **Project Settings** → **API** (on newer dashboards, click **Connect** at the top, then **App Frameworks**).
Copy these two values:

| Name in Netlify          | Where to find it in Supabase                                         |
|--------------------------|----------------------------------------------------------------------|
| `VITE_SUPABASE_URL`      | **Project URL**, e.g. `https://abcdxyz.supabase.co`                  |
| `VITE_SUPABASE_ANON_KEY` | **anon public** key (newer dashboards call it **Publishable key**)   |

The anon/publishable key is designed to be public. Your data is protected by the login plus the security rules in the SQL.
**Never** use the `service_role` or **secret** key in this app.

### 5) Put the code on GitHub, then deploy to Netlify

**A. GitHub**

1. On github.com click **+** → **New repository**. Name: `cctv-bill`, choose **Private**, then **Create repository**.
2. Click **uploading an existing file**. Drag in everything in this folder **except** `node_modules`, `dist` and any `.env` file.
   (Or use the GitHub Desktop app: *Add existing repository* → this folder → *Publish*.)
3. Click **Commit changes**.

**B. Netlify**

1. On <https://app.netlify.com> click **Add new site** → **Import an existing project** → **GitHub**, allow access, and pick `cctv-bill`.
2. The build settings fill in automatically from `netlify.toml` (build command `npm run build`, publish directory `dist`).
3. Before clicking deploy, open **Add environment variables** and add the two values from step 4:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon / publishable key
4. Click **Deploy**. After about 1 minute you get a link like `https://something.netlify.app`.
   You can change the name under **Site configuration** → **Change site name**.

If you add or change the keys later, go to **Deploys** → **Trigger deploy** → **Clear cache and deploy site**. The keys are only read during a deploy.

If the app shows **"Setup not finished"**, the keys are missing or have a typo. Fix them in Netlify and deploy again.

### 6) Add it to your phone's home screen

Open your Netlify link on the phone and log in. Then:

- **Android (Chrome):** tap the **⋮** menu → **Add to Home screen** (or **Install app**).
- **iPhone (Safari):** tap the **Share** button → **Add to Home Screen**.

Now it opens like a normal app, full screen, with the camera icon.

---

## Using the app

| Screen       | What you do there |
|--------------|-------------------|
| **Home**     | This month's sales, profit 🔒 and number of invoices. Buttons for a new quotation or invoice. |
| **New bill** | Tap **+ Add items**, search (e.g. `5mp`, `bulb`, `4g`), then tap **+** (tap again to add 1 more). Add custom items at the bottom of the list. Change qty or price on each line. Add discount and advance. Type the customer (old customers appear as you type). Then **Save as Quotation** or **Save as Invoice**. |
| **Bill view** | **Print / PDF**, **WhatsApp**, **Copy text**, **Edit**, **➜ Make Invoice** (for quotations), **✓ Mark paid**. |
| **History**  | Search by name, phone or bill number. Filter by Quotation/Invoice and Draft/Sent/Paid. Open, edit, duplicate, delete (tap twice). |
| **Settings** | Business name, phone and address for the invoice header, footer note and number prefixes. Product price editor: change cost/sell, add products, disable old ones. **Increase all sell prices by %** (with rounding to Rs 10 or Rs 100). |

Good to know:

- **Old bills never change.** Prices are copied into each bill when you save, so later price changes don't touch old bills.
- **Bill numbers:** `Q-2612-0001` = quotation, year 26, month 12, bill 1. Invoices are `INV-2612-0001`. Numbering starts again from 0001 each month. You can change `Q` / `INV` in Settings.
- Sending by **WhatsApp** marks a draft bill as **Sent**. Phone numbers like `077 123 4567` are converted to `94771234567` automatically.
- **Owner only box:** tap it to hide it if a customer is looking at your screen.
- If the phone reloads in the middle of a new bill, the unsaved bill comes back.
- **PDF on iPhone:** Print → pinch out on the preview → Share → **Save to Files** (or send on WhatsApp).
- **PDF on Android:** Print → choose printer **Save as PDF**.

### Free plan notes

- Supabase **pauses a free project after about 1 week with no use**. If the app stops loading, open the Supabase dashboard and click **Restore project**. Your data is kept.
- Backups: in Supabase → **Table Editor**, open a table (e.g. `invoices`) and use **Export to CSV** now and then.

---

## For developers

```bash
npm install
cp .env.example .env      # put your Supabase URL + anon key in .env
npm run dev               # http://localhost:5173
npm run build             # production build in dist/
```

- **Stack:** React 18 + Vite + plain CSS, `@supabase/supabase-js`, `react-router-dom`. There is no custom server.
- **Database:** `supabase/migrations/…_init.sql` holds the tables, RLS (`user_id = auth.uid()` on every table), auto-numbering trigger, `invoice_list` view (`security_invoker`), and these RPCs: `save_invoice` (header + lines in one transaction), `convert_quotation`, `duplicate_invoice` and `bulk_increase_sell_prices`. `supabase/seed.sql` adds the default product list and the `load_default_products()` RPC.
- **Owner data:** cost and profit are rendered only in the bill editor and on the dashboard. `src/lib/share.js` (WhatsApp/copy) and `src/pages/InvoiceView.jsx` (print/PDF) never read `unit_cost`.
- `prototype.html` is the original single-file prototype, kept for reference only.
