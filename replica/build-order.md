# Build Order

The project is sized XL. Deliver one vertical slice at a time and stop before adding unrelated features.

## Phase 1: Foundation

Acceptance:

- User login and logout
- Facility/location hierarchy
- RBAC and location scope
- Product and lot CRUD
- Database migrations and audit baseline

## Phase 2: Core inventory

Acceptance:

- Inventory browser
- Electronic stock card
- Lot and expiry views
- Adjust stock with reason and comment
- Record stock for physical count
- Stock history
- Negative balance prevention

## Phase 3: Receiving

Acceptance:

- Receipt header and line entry
- Partial receiving
- Lot and expiry capture
- Putaway
- Receipt reversals
- Posted receipt transactions

## Phase 4: Replenishment

Acceptance:

- Location-specific minimum, reorder, and maximum
- Preferred and replenishment bins
- Lead time and replenishment period
- Reorder report
- Import inventory levels

## Phase 5: Purchasing

Acceptance:

- Suppliers
- Requisition list, create, submit, approve, reject, and cancel
- Requisition line quantities
- Partial fulfilment

## Phase 6: Fulfillment

Acceptance:

- Shipment lifecycle
- Lot and bin allocation
- FEFO policy
- Pick, pack, and ship
- Shipment cancellation and reversal
- Picklist, delivery note, packing list, and attachments

## Phase 7: Transfers and counts

Acceptance:

- Inter-location transfer dispatch
- In-transit quantity
- Destination receipt
- Cycle-count schedule and variance resolution
- Concurrent movement handling

## Phase 8: Data operations

Acceptance:

- CSV import templates
- Validation preview
- Partial success reporting
- Safe commit
- Inventory and transaction exports

## Phase 9: Reports and integrations

Acceptance:

- Stock and movement reports
- Expiry report
- Consumption and forecast report
- Public REST API documentation
- Integration adapters isolated behind interfaces

## Deferred

- Cold-chain-specific validation
- Barcode hardware
- Offline operation
- Third-party partner networks
- Multi-tenant hosted service
