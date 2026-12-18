# Clean-Room OpenBoxes-Style Architecture

## Scope

This document describes an independent warehouse management system. It follows public functionality and UX patterns, not OpenBoxes implementation details.

## Recommended stack

- Web application: React or Next.js
- API: TypeScript with a modular monolith
- Database: PostgreSQL
- Cache/job queue: Redis only when event-driven processing is required
- Authentication: OIDC-compatible provider, with local users initially
- Authorization: RBAC plus facility/location scopes
- Observability: structured logs, metrics, audit events, and correlation IDs
- Deployment: containers behind a reverse proxy

## Module boundaries

| Module | Responsibility | Core entities |
| --- | --- | --- |
| Identity | Users, roles, permissions, facility scopes | User, Role, RoleAssignment |
| Facilities | Facility and location hierarchy | Facility, Location |
| Catalog | Products, categories, units, identifiers | Product, Category, UnitOfMeasure |
| Lots | Lot identities, serial data, expiry | Lot |
| Inventory | Balances, reservations, adjustments, stock counts | InventoryItem, InventoryLevel, CycleCount |
| Movements | Inbound, outbound, transfers, and reversal events | Transaction, Shipment, Transfer |
| Fulfillment | Requisitions, approvals, supplier purchasing, picking | Requisition, RequisitionLine, Supplier |
| Receiving | Receipts, partial receipt, putaway | Receipt, ReceiptLine |
| Documents | Generated and uploaded shipment documents | Document, DocumentLink |
| Reporting | Stock, transaction, expiry, consumption, and replenishment reports | Read models |
| Imports | File templates, validation, staged import, finalization | ImportJob, ImportRow |

## Core invariants

- Inventory quantity is never changed outside an inventory transaction.
- Every quantity change stores actor, reason, source, destination, and timestamp.
- A transaction must preserve total quantity across source and destination locations.
- Lot and expiry data cannot be changed implicitly by quantity adjustments.
- Shipment picking cannot allocate unavailable stock.
- FEFO allocation is policy-controlled and may be overridden only with a reason.
- Transfers reserve or in-transit quantities until destination receipt is recorded.
- Negative available quantity is prevented unless a corrective reversal is explicitly approved.
- Reject a cycle count if concurrent stock changes are unresolved or record their count type separately.
- Product deletion is soft-delete or blocked by audit and inventory associations.
- RBAC decisions include both permission and facility/location scope.

## Transaction model

Use immutable ledger entries plus mutable workflow records. A workflow changes status; its inventory impact is created once by a posted transaction.

For an adjustment:

1. Validate actor and location scope.
2. Lock the current inventory item.
3. Validate reason and resulting quantity.
4. Insert a transaction and update the available balance atomically.
5. Emit an inventory-changed event.

For shipment:

1. Create or reserve inventory for requested lines.
2. Pick lots and quantities.
3. Post a source-location stock movement when shipped.
4. Transition status only after the transaction commits.

## API conventions

- JSON only
- Resource IDs are opaque strings
- Pagination uses cursor or offset consistently per endpoint
- Mutating actions use explicit action names where state transitions matter
- Optimistic concurrency with `If-Match` or a version field
- Idempotency key required for receive, ship, transfer, and adjustment operations
- Errors use code, message, field_errors, request_id

## Security

- Authenticate every mutation and sensitive read.
- Authorization is evaluated by action, facility, location, and record state.
- Protect import, delete, and role-management actions with separate permissions.
- Encrypt secrets and transport, redact identifiers in logs, and retain audit events.
- No private endpoint or credential details are included.

## Data strategy

- PostgreSQL row constraints and database transactions enforce core stock invariants.
- Index product, lot, location, status, expiry, and transaction-time columns.
- Keep a normalized inventory balance and an append-only transaction ledger.
- Store import staging separately from committed inventory.
- Use read models for dashboards and reports.

## Build order

1. Identity and facility/location setup
2. Product, lot, and inventory foundation
3. Adjustment, record-stock, and stock-history flows
4. Receiving and putaway
5. Replenishment levels and reorder report
6. Requisition and supplier flow
7. Picking, packing, shipment, and shipment documents
8. Transfers and cycle counts
9. Imports and exports
10. Reports, integrations, and optional features

## Deployment

- Stateless API instances
- PostgreSQL with backups and point-in-time recovery
- Object storage for uploaded documents
- Reverse proxy for HTTPS
- Background workers for imports and report generation
- Migrations applied before application startup
