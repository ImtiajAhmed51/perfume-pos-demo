# ScentDesk interactive demo

Choose Admin, Manager or Cashier on the sign-in screen and click **Sign in**. Admin can add products, receive purchases and export the combined branch report. Manager can operate Main or Dhanmondi, dispatch or receive stock, collect invoice payments and view the active branch report. Cashier can sell from Dhanmondi and view their own sales history.

The workspace starts with 20 sample products. Stock and transactions are stored in IndexedDB and shared by tabs on the same browser origin. Each device or browser profile has its own workspace. Clearing site data removes the workspace. The Admin footer has a **Reset demo data** action.

## Vercel

Import the Git repository and select this demo branch. Set the Root Directory to `web` and use the Next.js preset. The included configuration builds a static export into `out`. The app uses browser demo profiles and requires no environment variables, database connection or API deployment.

Locally, run `npm ci` and `npm run build` at the repository root. Serve `web/out` with a static HTTP server to test the production output.

The demo uses simulated role access and manually recorded payment methods. Administrative actions, stock batches, shift reconciliation and purchase orders are simulated within the same browser workspace. Use sample operator credentials only.
