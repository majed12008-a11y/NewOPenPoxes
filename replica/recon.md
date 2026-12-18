# Recon map: OpenBoxes (Web)

Scope: Full OpenBoxes application
For: My own business
Date: 2026-12-18

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | Official marketing site | https://openboxes.com | Positioning, target users, key supply-chain capabilities |
| 2 | Official feature guide | https://docs.openboxes.com/en/latest/about/features/ | Dashboard, inventory browser, transaction history, complex products, lot and expiry tracking |
| 3 | Official documentation home | https://docs.openboxes.com/en/latest/ | Getting started, administration, API, user, and onboarding sections |
| 4 | Official user guide | https://docs.openboxes.com/en/latest/user-guide/ | Links to knowledge base, community support, tutorials, and video resources |
| 5 | Public API documentation index | https://docs.openboxes.com/en/latest/api-guide/ | Public integration and API entry point; detailed routes not recovered in this pass |
| 6 | Public demo entry | https://openboxes.cloud/demo | Demo access for visual and flow verification; no account created |
| 7 | Local running instance check | http://localhost:8080 | Not reachable during recon; no private account or network traffic inspected |
| 8 | Inventory-level guide | https://help.openboxes.com/article/299-manage-inventory-levels | Minimum, reorder, maximum, lead time, replenishment period, and preferred/replenishment bins |
| 9 | Outbound documents guide | https://help.openboxes.com/article/302-outbound-shipment-documents | Picklists, delivery notes, packing lists, certificates, and shipment attachments |
| 10 | Inventory adjustment guide | https://help.openboxes.com/article/41-inventory-adjustments-and-stock-counts | Adjust stock versus record stock, reason codes, comments, and lot editing |

## Core loop

Users receive or add stock, organize it by location and lot, monitor availability and expiry, pick or transfer it to a destination, ship or consume it, and review the resulting transaction history.

## Screens

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Login | Public/auth entry | Authenticate an existing user | user name, password, sign-in, reset or help action | empty, filled, error, unknown permission |
| S02 | Main dashboard | Post-login landing page | Review real-time inventory and operational indicators | summary cards, alerts, recent activity, navigation | loading, filled, empty, permission restricted |
| S03 | Facility/location selector | Dashboard and global navigation | Choose the active facility, location, or scope | search, location hierarchy, selector, current location | loading, selected, unavailable |
| S04 | Inventory browser | Inventory navigation | Find and browse stock across locations | search, filters, product table, location and lot columns, pagination | empty, loading, filtered, filled, no permission |
| S05 | Product detail / stock card | Inventory browser product row | Inspect product identity and current stock | product summary, stock totals, locations, lots, transactions | loading, filled, missing |
| S05A | Electronic stock card | Global search or product row | Review stock by lot, location, and bin; edit inventory levels | lot table, location/bin columns, edit product, inventory levels, manage lots | loading, in stock, out of stock, filtered, permission restricted |
| S06 | Stock history | Product detail / transaction history | Review movements and inventory adjustments | transaction table, filters, date range, export action | empty, loading, filtered, filled |
| S07 | Product management | Product navigation | Create and maintain complex product records | product form, categories, units, identifiers, lot policy, stock settings | create, edit, validation error, inactive |
| S08 | Record stock / stock adjustment | Inventory or stock-card action | Increase, decrease, or correct inventory | product and lot picker, location, quantity, reason, comment | empty, filled, validation error, submitted |
| S09 | Receiving | Inbound or receiving navigation | Register incoming stock and expected quantities | requisition or shipment header, line editor, lot, expiry, quantity, location | empty, loading, partially received, complete, error |
| S10 | Putaway | Receiving or location navigation | Move received stock into storage locations | source and destination pickers, quantity, bin or shelf, task status | pending, in progress, complete, mismatch |
| S11 | Reorder / replenishment | Dashboard or inventory action | Identify products below reorder levels | reorder list, thresholds, suggested quantity, order action | no shortage, filtered, filled |
| S12 | Purchase/requisition list | Purchasing or orders navigation | Browse and manage demand and purchase documents | document table, status, supplier, facility, date, filters | empty, draft, submitted, approved, rejected |
| S13 | Purchase/requisition detail | Requisition row | Review and edit a purchasing document | header, line items, quantities, approvals, notes, status actions | draft, submitted, approval, cancelled, complete |
| S14 | Supplier management | Setup or purchasing navigation | Maintain supplier records | supplier form, contact fields, address, active status | create, edit, inactive, validation error |
| S15 | Shipment list | Outbound or shipments navigation | Track shipments and their status | shipment table, origin, destination, status, dates, filters | empty, draft, picked, shipped, received, cancelled |
| S16 | Pick and packing | Shipment detail action | Allocate and pack stock for dispatch | pick list, location, lot, expiry, quantity, packing confirmation | pending, partial, complete, shortage, FEFO conflict |
| S17 | Shipment detail | Shipment row | Review or update a shipment | header, destination, items, status timeline, documents, tracking | draft, in transit, received, cancelled, error |
| S18 | Transfer / stock movement | Inventory or transfers navigation | Move stock between facilities or locations | source, destination, items, lots, quantities, reason, status | draft, in transit, received, cancelled |
| S19 | Cycle count | Inventory operations navigation | Schedule and execute physical stock counts | count plan, location, product, expected and counted quantities, variance | scheduled, in progress, complete, discrepancy |
| S20 | Expiry and cold-chain review | Inventory/dashboard alert action | Find expiring, expired, or controlled stock | expiry filters, FEFO state, lot list, location, alert severity | none, warning, expired, restricted |
| S21 | Reporting and exports | Reports navigation | Analyze stock, movements, consumption, or replenishment | report picker, filters, date range, table/chart, export | loading, empty, filled, export error |
| S22 | Administration | Settings navigation | Configure facilities, locations, users, roles, and system options | navigation tree, configuration forms, role matrix, integration settings | loading, saved, validation error, permission denied |
| S23 | Import/export | Administration or data operations | Load existing data and export operational records | file picker, template, field mapping, preview, progress, errors | idle, validating, running, complete, failed |
| S24 | Inventory-level editor | Electronic stock card > Edit Product > Inventory Levels | Set location-specific replenishment targets and bins | status, location, bin, ABC class, minimum, reorder, maximum, lead time, replenishment period | create, edit, delete, validation error, saved |
| S25 | Adjust stock modal | Lot row in electronic stock card | Add or subtract one lot's quantity with a reason | quantity, reason code, optional comment, save/cancel | open, valid, invalid, submitting, saved |
| S26 | Record stock modal | Electronic stock card > Record Stock | Overwrite product inventory after a physical count | lot/expiry rows, new quantity, add line, stock-count comment, line comment | no change, adjusted, multiple lots, validation error, saved |
| S27 | Shipment documents | Shipment detail > Documents | View, download, print, or upload shipment paperwork | generated documents, attachments, links, download, print | no documents, generated, uploaded, download error |

## Flows

```
F01 Identify stock
    S02 dashboard -> S03 location scope -> S04 inventory browser -> S05 product detail
    happy path clicks: 3-5
    edge: no stock, inactive product, permissions deny location, expired lots

F02 Receive inbound stock
    S09 receiving -> S09 line/lots -> S10 putaway -> S05 stock card -> S06 history
    happy path clicks: 6-10
    edge: partial receipt, duplicate lot, expiry missing, over-received quantity, putaway conflict

F03 Replenish or purchase
    S11 reorder -> S12 requisition list -> S13 requisition detail -> S14 supplier
    happy path clicks: 5-8
    edge: no reorder point, approval needed, supplier missing, partial fulfilment

F04 Ship stock
    S15 shipment list -> S17 shipment detail -> S16 pick and pack -> S17 shipped status
    happy path clicks: 6-10
    edge: insufficient stock, FEFO mismatch, split shipment, cancelled pick, destination unavailable

F05 Transfer stock
    S18 transfer -> S18 item selection -> S18 dispatch -> destination receipt -> S06 history
    happy path clicks: 5-9
    edge: in-transit stock, source/destination same, partial receive, lot split, permission mismatch

F06 Adjust inventory
    S04 inventory browser -> S05 stock card -> S08 stock adjustment -> S06 history
    happy path clicks: 4-6
    edge: negative balance, invalid reason, missing lot, unauthorized adjustment

F07 Count a location
    S19 cycle count -> count entry -> variance resolution -> S06 history
    happy path clicks: 5-10
    edge: concurrent count, stock moves during count, recount, barcode unavailable

F08 Set up facilities and users
    S22 administration -> facility/location setup -> user/role setup -> S02 dashboard
    happy path clicks: 8-12
    edge: duplicate code, restricted role, no active facility, location hierarchy cycle

F09 Import existing inventory
    S23 import/export -> template/file -> validation preview -> run -> S04 inventory browser
    happy path clicks: 5-8
    edge: malformed file, unknown product/location, duplicate lot, partial success, rollback

F10 Configure replenishment for a location
    S05A electronic stock card -> S24 inventory levels -> location/bin and quantities -> save
    happy path clicks: 5-7
    edge: location missing, preferred bin invalid, minimum greater than maximum, use import instead

F11 Adjust one lot
    S05A electronic stock card -> S25 adjust stock -> reason/comment -> S06 stock history
    happy path clicks: 3-5
    edge: adjustment feature disabled, invalid reason, negative result, concurrent stock movement

F12 Record a physical count
    S05A electronic stock card -> S26 record stock -> lot quantities/comments -> S06 stock history
    happy path clicks: 4-8
    edge: no quantity change, lot typo, duplicate lot, concurrent count, partial save

F13 Download shipment paperwork
    S17 shipment detail -> S27 documents -> picklist/delivery/packing list/download
    happy path clicks: 2-4
    edge: shipment changed after generation, missing document, upload failed, cancelled item
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Primary navigation | top bar, side menu, breadcrumbs, facility selector | default, collapsed, selected, loading, restricted | all |
| Data table | sortable, filterable, selectable, paginated | loading, empty, filtered, error, selected | inventory, stock history, shipments, requisitions, reports |
| Search | global or scoped | idle, typing, no results, results, loading | inventory, products, suppliers, locations |
| Form | vertical, inline, modal | pristine, valid, invalid, submitting, saved | products, stock, receiving, admin |
| Product/lot/location picker | text, dropdown, hierarchy, barcode-like input | idle, selected, unavailable, validation error | receiving, putaway, pick, transfer, adjustment |
| Quantity editor | integer, decimal, unit-of-measure | valid, zero, negative, over-available, unit mismatch | receiving, stock, shipment, transfer |
| Status badge/timeline | draft, pending, approved, in transit, complete, cancelled | neutral, warning, success, error | requisitions, shipments, transfers |
| Alert/notification | expiry, reorder, shortage, system, validation | info, warning, critical, dismissed | dashboard, inventory, picking |
| Date and expiry controls | date range, date picker, relative filter | empty, valid, invalid, timezone normalized | history, expiry, reports |
| Modal/dialog | confirm, detail, split, override | open, busy, validation error, closed | receiving, adjustments, cycle counts |
| Import preview | mapping, row validation, progress | idle, validating, partial, complete, failed | imports |
| Export action | CSV, printable report, selected result | idle, generating, downloaded, error | inventory, reports, history |

## Inferred data model

```
Facility  id, code, name, status, address, settings
          evidence: facility/location selection and administration
          confidence: high

Location  id, facility_id, parent_location_id, code, name, type, active
          evidence: putaway, transfer, cycle count, and inventory scope
          confidence: high

Product  id, code, name, description, category, units, status, reorder_point
         evidence: product management, inventory browser, stock card
         confidence: high

Lot  id, product_id, lot_number, expiry_date, serial_or_variant_data, status
     evidence: lot and expiry tracking
     confidence: high

InventoryItem  id, product_id, lot_id, location_id, quantity, available_quantity
               evidence: real-time stock, putaway, transfer, and stock adjustment
               confidence: high

Transaction  id, type, source_location_id, destination_location_id,
             product_id, lot_id, quantity, actor_id, occurred_at, reason
             evidence: stock history and transaction audit trail
             confidence: high

InventoryLevel  id, product_id, location_id, status, abc_class, comments,
                preferred_bin_id, replenishment_bin_id, min_quantity,
                reorder_quantity, max_quantity, expected_lead_time_days,
                replenishment_period_days, forecast_quantity, forecast_period
                evidence: inventory-level public guide
                confidence: high

InboundShipment  id, supplier_id, destination_facility_id, status, reference,
                 received_at
                 evidence: receiving and shipment records
                 confidence: medium

Requisition  id, facility_id, destination_location_id, status,
             requested_by, approved_by, created_at
             evidence: purchasing/requisition workflow
             confidence: medium

RequisitionLine  id, requisition_id, product_id, quantity_requested,
                 quantity_received, status
                 evidence: document line items
                 confidence: medium

Supplier  id, code, name, contact, address, status
          evidence: supplier management
          confidence: medium

Shipment  id, origin_location_id, destination, status, shipped_at,
          tracking, courier
          evidence: outbound shipment and tracking
          confidence: medium

User  id, username, name, status, facility_permissions
      evidence: authentication and role-restricted administration
      confidence: high

Role  id, name, permissions
      evidence: permission denied states and administration
      confidence: high

CycleCount  id, location_id, status, started_at, completed_at, actor_id
            evidence: cycle count workflow
            confidence: medium

Report  id or computed, report_type, filters, result_rows, exported_at
        evidence: reporting and exports
        confidence: guess
```

Relationships: Facility 1-n Location; Location 1-n InventoryItem; Product 1-n Lot; Lot 1-n InventoryItem; Product 1-n InventoryLevel; Location 1-n InventoryLevel; Product 1-n Transaction; Location 1-n Transaction as source or destination; Supplier 1-n Requisition; Requisition 1-n RequisitionLine; Facility 1-n Shipment; User 1-n Transaction and approvals.

## Feature matrix

See `features.csv`. Must: 42, should: 21, could: 9, skip: 3.

## Out of scope (cannot or should not be cloned)

- OpenBoxes' proprietary hosted services, branding, logos, and managed Lift infrastructure
- Partner integrations and live data owned by DHIS2, ERPs, suppliers, couriers, or other external networks
- A customer's private inventory, facilities, users, and transaction data
- Regulated cold-chain, controlled-substance, and healthcare workflows unless supported by applicable local licensing and validation
- Licensed firmware, hardware integrations, barcode devices, or paid third-party modules
- Direct copying of OpenBoxes source code, private endpoints, database migrations, or implementation details

## Size

Screens 27, flows 13, entities 14. Hard parts: stock reservation and concurrency, lot/expiry/FEFO rules, location hierarchies, audit transactions, receiving and shipment reversals, role permissions, imports, integrations, offline/barcode operation. Size: XL.

## Architecture handoff

- Architecture: `architecture.md`
- Core schema: `schema.sql`
- API contract: `api.md`
- Implementation order: `build-order.md`
- Next step: `/replica-build`
