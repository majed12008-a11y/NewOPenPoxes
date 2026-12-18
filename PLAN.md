# Goal

Convert the OpenBoxes recon map into an implementation-ready architecture for a clean-room warehouse management clone.

# Constraints

- Rebuild functionality and UX patterns only; do not copy OpenBoxes branding, source code, private APIs, or owned data.
- Keep public documentation and the recon map as evidence sources.
- Preserve auditability for stock movements, lots, expiry dates, and role permissions.
- Prefer a modular monolith and standard web stack until separate scaling requirements are proven.
- Do not introduce generated code or dependencies until the architecture and build order are reviewed.

# Steps

1. [x] Create `replica/architecture.md` — document stack, modules, boundaries, key invariants, observability, and deployment shape; verify every must-have feature has an owning module.
2. [x] Create `replica/schema.sql` — define core entities, constraints, indexes, and audit-friendly movement tables for facilities, locations, products, lots, inventory, transactions, shipments, requisitions, users, and roles; verify the SQL is syntactically valid with the chosen engine.
3. [x] Create `replica/api.md` — define public REST resources and essential operation contracts without copying private OpenBoxes routes; verify each core flow has a documented happy path and key error cases.
4. [x] Create `replica/build-order.md` — split the XL project into phases and feature slices with acceptance checks; verify Must features are scheduled before Should/Could.
5. [x] Update `replica/recon.md` — add architecture handoff and the next `/replica-build` step; verify counts and links remain consistent.
6. [x] Create a runnable MVP — add `index.html`, `styles.css`, and `app.js`; verify a local HTTP server serves the dashboard and navigation works.
7. [x] Add core MVP interactions — search inventory, create adjustments, and switch operational views; verify actions update the displayed data and local storage.
8. [x] Create the Node/PostgreSQL MVP API — add package manifest and server routes; verify product and adjustment endpoints return persisted database values.
9. [x] Connect the browser inventory view to the API — replace localStorage-only inventory reads/writes; verify reload persistence and adjustment transactions.
10. [x] Add receiving and shipment seed workflows — expose operational records and core status transitions; verify database-backed lists and state changes.
11. [x] Add receiving creation and posting endpoints — create receipt lines, complete a receipt transactionally, and update inventory plus ledger; verify browser and API workflows.
12. [x] Aggregate inventory by product across lots — prevent duplicate product rows after receiving different lots; verify the API returns one row per product.
13. [x] Add receiving validation tests and repeat-complete protection — verify completed receipts return 409 and invalid lines return 422.
14. [x] Add and run API tests — create `test/api.test.js`; verify products, invalid receiving, repeat completion, and successful transaction posting.
15. [x] Add shipment creation and posting — add shipment lines and database transactions; verify insufficient stock, successful ship, and repeat ship protection.
16. [x] Add live dashboard, reorder levels, and FEFO allocation — expose summary and level APIs, aggregate dashboard data, and allocate shipments across expiry-sorted lots.
17. [x] Add authentication and role scopes — add encrypted credentials, login sessions, role guards, facility scope, and login UI; verify login, forbidden access, and logout.

# Out of scope

- Private OpenBoxes source or endpoints
- OpenBoxes branding and managed-hosting services
- Third-party partner network data
- Real user credentials or private inventory data
- Implementation of the application itself in this phase

# Verification

- Parse `replica/features.csv` and confirm its Must rows are represented by architecture modules and build slices.
- Run SQLite syntax validation for the core schema with an ephemeral database.
- Review `replica/architecture.md`, `replica/api.md`, and `replica/build-order.md` for internal consistency.
- Confirm no private routes, credentials, owned source, or branding were introduced.

# Open questions

- Database engine: PostgreSQL is assumed; this can change before implementation.
- Authentication: local users plus optional external identity providers is assumed.
- Deployment: containerized web service is assumed.
- Exact barcode and offline requirements need a later user decision.

## What didn't work

- No running local instance was available on port 8080, so the architecture cannot use visually observed route names or private UI behavior.
- The first SQLite validation command had PowerShell/Python quoting errors; rerunning with a single-quoted Python `-c` command validated all 18 tables and 4 explicit indexes successfully.
- Initial browser clicks were intercepted by the page viewport; navigation was verified through direct DOM activation, and inventory search plus stock adjustment were verified in the live browser.
- The preview server stopped after a prior browser session; it was restarted on port 4173 and the browser test suite continued on the live page.
- Browser page IDs were not persistent across later tool turns; API and database verification continued successfully, and receiving creation/completion were verified in the browser while the page was attached.
- The live dashboard initially retained a static inventory-value card; it was replaced with the database-backed inventory-transaction count.
