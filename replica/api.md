# API Contract

Base path: `/api/v1`

All mutations require authentication, facility/location authorization, an authenticated actor, and an idempotency key where noted.

## Resources

| Resource | Operations |
| --- | --- |
| Facilities | list, get, create, update |
| Locations | list, get, create, update |
| Users | list, get, create, update, deactivate |
| Roles | list, get, assign |
| Products | list, get, create, update, deactivate |
| Lots | list, get, create, update |
| Inventory | list, get, adjust, record |
| Inventory levels | list, get, upsert, delete |
| Transactions | list, get |
| Requisitions | list, get, create, submit, approve, reject, cancel |
| Suppliers | list, get, create, update |
| Receipts | list, get, create, submit, put-away |
| Shipments | list, get, create, reserve, pick, pack, ship, cancel |
| Transfers | list, get, create, dispatch, receive, cancel |
| Cycle counts | list, get, create, start, count, complete |
| Imports | create job, upload, validate, preview, commit, get status |
| Reports | expiry, stock, movements, consumption, replenishment |
| Documents | list, upload, get, download |

## Core operations

### Adjust inventory

`POST /inventory-items/{id}/adjust`

```json
{
  "quantity": "500",
  "reason_code": "missing",
  "comment": "Physical check",
  "idempotency_key": "opaque-client-key"
}
```

Success: `200` with updated inventory item and transaction.

Errors:

- `422` invalid quantity, reason, or negative resulting balance
- `403` location permission denied
- `409` version conflict or idempotency-key reuse

### Record physical stock

`POST /products/{id}/record-stock`

```json
{
  "location_id": "loc-1",
  "lines": [
    {
      "lot_id": "lot-1",
      "lot_number": "ABC",
      "expiry_date": "2027-01-31",
      "new_quantity": "500",
      "comment": "Physical count"
    }
  ],
  "comment": "Monthly count"
}
```

Success: `200` with transaction references.

Errors: `422` duplicate lot, invalid expiry, quantity mismatch, or invalid location.

### Receive stock

`POST /receipts/{id}/submit`

```json
{
  "lines": [
    {
      "product_id": "product-1",
      "lot_number": "LOT-100",
      "expiry_date": "2027-06-30",
      "quantity": "100",
      "putaway_location_id": "bin-12"
    }
  ]
}
```

Success: `200` with posted inventory transactions.

Errors: `422` overreceipt, missing putaway location, duplicate line, or partial-receipt configuration conflict.

### Transfer stock

`POST /transfers/{id}/dispatch`

```json
{
  "lines": [
    {
      "product_id": "product-1",
      "lot_id": "lot-1",
      "quantity": "20"
    }
  ]
}
```

Success: `200` with in-transit status and source ledger entry.

### Receive transfer

`POST /transfers/{id}/receive`

```json
{
  "destination_location_id": "loc-2",
  "lines": [
    {
      "product_id": "product-1",
      "lot_id": "lot-1",
      "quantity": "20"
    }
  ]
}
```

Success: `200` with destination ledger entry.

### Pick shipment

`POST /shipments/{id}/pick`

```json
{
  "lines": [
    {
      "shipment_line_id": "ship-line-1",
      "lots": [
        {
          "lot_id": "lot-1",
          "quantity": "10"
        }
      ]
    }
  ],
  "allocation_policy": "fefo"
}
```

Success: `200` with reservations or pick confirmations.

Errors: `409` insufficient available stock or concurrent allocation; `422` invalid FEFO override.

### Ship shipment

`POST /shipments/{id}/ship`

Success: `200` with status `shipped` and posted source inventory transaction.

Errors: `409` unpicked or packed quantity mismatch; `422` missing destination or required document.

### Create requisition

`POST /requisitions`

```json
{
  "facility_id": "facility-1",
  "supplier_id": "supplier-1",
  "lines": [
    {
      "product_id": "product-1",
      "quantity_requested": "50"
    }
  ]
}
```

Success: `201` with draft requisition.

Errors: `422` missing facility, supplier, or product; `403` requisition permission denied.

### Import inventory

1. `POST /imports` with import type
2. `POST /imports/{id}/upload`
3. `POST /imports/{id}/validate`
4. `GET /imports/{id}` for row results
5. `POST /imports/{id}/commit`

Rules:

- Validation is non-destructive.
- Commit creates a staged inventory transaction only after every blocking row is resolved.
- Partial success is returned explicitly with accepted, rejected, and warning counts.
- Commit is idempotent.

## Standard errors

```json
{
  "code": "INVALID_QUANTITY",
  "message": "The resulting quantity is invalid",
  "field_errors": {
    "quantity": "Must not make available quantity negative"
  },
  "request_id": "req-123"
}
```
