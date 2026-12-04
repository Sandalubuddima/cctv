# CCTV Bill: quotations & invoices on your phone

A phone app (web app) for making CCTV quotations and invoices on site.

- Pick cameras from your price list, or add custom items (installation, cable, labour).
- Your **cost and profit** show only to you. They never appear on the printout, PDF or WhatsApp message.
- Save as a **quotation**, then turn it into an **invoice** with one tap.
- Print or save as PDF (A4), send by WhatsApp, or copy the text.
- See history, mark bills as paid, and check this month's sales and profit.
- **No login, no server, works offline.** All data is saved inside your phone's browser.

---

## ⚠️ Important: your data lives only on your phone

There is no online database. Bills, customers and prices are stored in the browser on the phone you use. So:

- **Make a backup every week:** Settings → **Download backup** or **Share backup** (send it to your own WhatsApp, Google Drive or email).
  The Home screen shows a yellow reminder when your last backup is older than 7 days.
- **Clearing the browser's "site data" or uninstalling the browser deletes everything.** Only a backup brings it back.
- **New phone?** Open the app on the new phone → Settings → **Restore backup** → choose the latest `cctv-backup-YYYY-MM-DD.json` file.
- The app asks the browser to keep the data permanently. You can see this in Settings → **Phone storage**.
  Adding the app to the home screen (step 3 below) helps with this.
- Each phone or browser has its **own separate data**. Use one phone for billing.

---

## Setup (one time, about 10 minutes)

No Supabase, no keys and no environment variables. You only need **GitHub** and **Netlify**, both free.

### 1) Put the code on GitHub

The code is in the GitHub repository `cctv`. When it changes, push it to GitHub and Netlify updates the app by itself.

### 2) Deploy on Netlify

1. Go to <https://app.netlify.com> → **Add new site** → **Import an existing project** → **GitHub**, then pick the `cctv` repository.
2. The settings fill in automatically from `netlify.toml` (build command `npm run build`, publish directory `dist`). **Do not add any environment variables.**
3. Click **Deploy**. After about 1 minute you get a link like `https://something.netlify.app`.
   You can change the name under **Site configuration** → **Change site name**.

**If the site was already set up for the old Supabase version:** open Netlify → **Site configuration** → **Environment variables** and delete `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. They are not needed any more. Your old Supabase project is not used, and you can delete it in Supabase if you want.

### 3) Add it to your phone's home screen

Open the Netlify link on your phone once, while you have internet. Then:

- **Android (Chrome):** tap the **⋮** menu → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** tap the **Share** button → **Add to Home Screen**.

It now opens like a normal app, full screen, and **works without internet**.
When a new version is pushed to GitHub, the app updates itself the next time it opens with internet.

**iPhone note:** open the app from the **home screen icon** every time. On iPhone, Safari and the home-screen app keep **separate** data.

---

## Using the app

| Screen       | What you do there |
|--------------|-------------------|
| **Home**     | This month's sales, profit 🔒 and number of invoices. Buttons for a new quotation or invoice. Backup reminder. |
| **New bill** | Tap **+ Add items**, search (e.g. `5mp`, `bulb`, `4g`), then tap **+** (tap again to add 1 more). Add custom items at the bottom of the list. Change qty or price on each line. Add discount and advance. Type the customer (old customers appear as you type). Then **Save as Quotation** or **Save as Invoice**. |
| **Bill view** | **Print / PDF**, **WhatsApp**, **Copy text**, **Edit**, **➜ Make Invoice** (for quotations), **✓ Mark paid**. |
| **History**  | Search by name, phone or bill number. Filter by Quotation/Invoice and Draft/Sent/Paid. Open, edit, duplicate, delete (tap twice). |
| **Settings** | Backup (download / share / restore), business details for the invoice header, product price editor (cost/sell, add, disable), **increase all sell prices by %**, PIN lock, storage status. |

### PIN lock (optional, off by default)

Settings → **PIN lock** → **Set a 4-digit PIN**.

When a PIN is set:

- **Locked until you type the PIN:** cost, profit, Settings (prices) and backups.
- **Still works without the PIN:** making bills, viewing and sharing invoices, and history.
- **Locks again automatically:** when you leave the app, or after 5 minutes without touching it. Use **Lock now** to lock it straight away.

The PIN itself is never saved. Only a scrambled (hashed) version is kept, and it is not included in backups.
**Forgot the PIN?** The only way out is to clear the site data and restore your latest backup. So keep your backups up to date.

### Good to know

- **Old bills never change.** Prices are copied into each bill when you save, so later price changes don't touch old bills.
- **Bill numbers:** `Q-2612-0001` = quotation, year 26, month 12, bill 1. Invoices are `INV-2612-0001`. Numbering starts again from 0001 each month, and a number is never used twice. You can change `Q` / `INV` in Settings.
- Sending by **WhatsApp** marks a draft bill as **Sent**. `077 123 4567` is sent to `94771234567` automatically.
- **Owner only box:** tap it to hide it if a customer is looking at your screen.
- If the phone reloads in the middle of a new bill, the unsaved bill comes back.
- **PDF on iPhone:** Print → pinch out on the preview → Share → **Save to Files**.
- **PDF on Android:** Print → choose printer **Save as PDF**.

---

## For developers

```bash
npm install
npm run dev       # http://localhost:5173 (service worker is off in dev)
npm run build     # production build in dist/ (includes sw.js)
npm run preview   # test the production build + offline mode on http://localhost:4173
```

- **Stack:** React 18 + Vite + plain CSS, **Dexie.js** (IndexedDB) and **vite-plugin-pwa** (Workbox service worker, auto-update). There is no backend.
- **Data:** `src/lib/db.js` defines the schema: `profile`, `products`, `customers`, `invoices`, `invoice_items`, `counters` and `meta`. On first open, the `populate` hook loads the 38 products from `src/lib/seedProducts.js`.
- `src/lib/api.js` does all reads and writes. Saving a bill writes the header, lines and number counter in one transaction.
- `src/lib/backup.js` handles JSON export/import. Format: `{ app: "cctv-bill", version: 1, exportedAt, tables: {…} }`. Restore replaces all tables in one transaction.
- `src/lib/pin.js` stores the PIN as PBKDF2-SHA256 (150k iterations, random salt) in `meta`.
- **Owner data:** cost and profit are rendered only in the bill editor, the product picker, the dashboard and Settings. `src/lib/share.js` (WhatsApp/copy) and `src/pages/InvoiceView.jsx` (print/PDF) never read `unit_cost`.
- `prototype.html` is the original single-file prototype, kept for reference only.
