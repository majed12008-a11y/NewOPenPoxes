const test = require("node:test");
const assert = require("node:assert/strict");
const { Pool } = require("pg");

const baseUrl = process.env.API_BASE_URL || "http://127.0.0.1:4173";

let tokenPromise;

async function getToken() {
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const login = await request("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "admin123" })
      });
      assert.equal(login.status, 200);
      return login.body.token;
    })();
  }
  return tokenPromise;
}

async function request(path, options = {}) {
  let headers = { ...(options.headers || {}) };
  if (path !== "/api/v1/auth/login") {
    headers.Authorization = `Bearer ${await getToken()}`;
  }
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const body = await response.json();
  return { status: response.status, body };
}

test("requires authentication and permits viewer reads but rejects mutations", async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/v1/products`);
  assert.equal(unauthenticated.status, 401);

  const viewerLogin = await request("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "viewer", password: "viewer123" })
  });
  assert.equal(viewerLogin.status, 200);

  const read = await fetch(`${baseUrl}/api/v1/products`, {
    headers: { Authorization: `Bearer ${viewerLogin.body.token}` }
  });
  assert.equal(read.status, 200);

  const forbidden = await fetch(`${baseUrl}/api/v1/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${viewerLogin.body.token}`
    },
    body: JSON.stringify({
      code: "MED-FORBIDDEN",
      name: "لا يجوز للمراجع",
      category: "اختبار",
      quantity: 1,
      lot: "LT-FORBIDDEN",
      expiry: "2028-12-31"
    })
  });
  assert.equal(forbidden.status, 403);
  assert.equal((await forbidden.json()).code, "FORBIDDEN");
});

test("returns seeded and persisted products", async () => {
  const result = await request("/api/v1/products");
  assert.equal(result.status, 200);
  assert.ok(Array.isArray(result.body));
  assert.ok(result.body.length >= 6);
  assert.ok(result.body.every(product => product.code && product.name));
});

test("rejects receiving requests without a supplier or lines", async () => {
  const result = await request("/api/v1/receiving", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ supplier: "", lines: [] })
  });
  assert.equal(result.status, 422);
  assert.equal(result.body.code, "INVALID_RECEIVING");
});

test("rejects receiving line values without required fields", async () => {
  const result = await request("/api/v1/receiving", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      supplier: "اختبار آلي",
      lines: [{ product_code: "MED-1042", lot: "", expiry: "", quantity: 1 }]
    })
  });
  assert.equal(result.status, 422);
  assert.equal(result.body.code, "INVALID_RECEIVING_LINE");
});

test("creates and completes a receiving, then prevents duplicate completion", async () => {
  const created = await request("/api/v1/receiving", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      supplier: "اختبار آلي",
      lines: [{
        product_code: "MED-1042",
        lot: `LT-AUTO-${Date.now()}`,
        expiry: "2028-12-31",
        quantity: 3
      }]
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, "receiving");

  const completed = await request(`/api/v1/receiving/${created.body.id}/complete`, {
    method: "POST"
  });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.status, "complete");
  assert.equal(completed.body.lines_posted, 1);

  const repeated = await request(`/api/v1/receiving/${created.body.id}/complete`, {
    method: "POST"
  });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.code, "RECEIVING_COMPLETE");
});

test("creates and ships a shipment, then prevents duplicate shipping", async () => {
  const created = await request("/api/v1/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "اختبار آلي للشحن",
      lines: [{ product_code: "MED-3365", quantity: 1 }]
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, "ready");

  const shipped = await request(`/api/v1/shipments/${created.body.id}/ship`, {
    method: "POST"
  });
  assert.equal(shipped.status, 200);
  assert.equal(shipped.body.status, "shipped");
  assert.equal(shipped.body.lines_posted, 1);

  const repeated = await request(`/api/v1/shipments/${created.body.id}/ship`, {
    method: "POST"
  });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.code, "SHIPMENT_SHIPPED");
});

test("rejects shipment requests without a destination or lines", async () => {
  const result = await request("/api/v1/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ destination: "", lines: [] })
  });
  assert.equal(result.status, 422);
  assert.equal(result.body.code, "INVALID_SHIPMENT");
});

test("rejects shipping when available stock is insufficient", async () => {
  const created = await request("/api/v1/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "اختبار نقص المخزون",
      lines: [{ product_code: "MED-5107", quantity: 999999 }]
    })
  });
  assert.equal(created.status, 409);
  assert.equal(created.body.code, "INSUFFICIENT_STOCK");
});

test("returns live dashboard and inventory level summaries", async () => {
  const dashboard = await request("/api/v1/dashboard");
  assert.equal(dashboard.status, 200);
  assert.equal(typeof dashboard.body.units, "number");
  assert.equal(typeof dashboard.body.low_stock_items, "number");
  assert.equal(typeof dashboard.body.transaction_count, "number");
  assert.ok(Array.isArray(dashboard.body.chart));

  const levels = await request("/api/v1/inventory-levels");
  assert.equal(levels.status, 200);
  assert.ok(levels.body.length >= 6);
  assert.ok(levels.body.every(level => level.reorder_quantity >= level.min_quantity));
});

test("updates inventory reorder levels and rejects invalid maxima", async () => {
  const invalid = await request("/api/v1/inventory-levels/MED-3365", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      min_quantity: 300,
      reorder_quantity: 400,
      max_quantity: 350,
      preferred_bin: "C-04",
      replenishment_bin: "REPL-01",
      expected_lead_time_days: 7,
      replenishment_period_days: 30
    })
  });
  assert.equal(invalid.status, 422);
  assert.equal(invalid.body.code, "INVALID_INVENTORY_LEVEL");

  const valid = await request("/api/v1/inventory-levels/MED-3365", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      min_quantity: 200,
      reorder_quantity: 300,
      max_quantity: 1000,
      preferred_bin: "C-04",
      replenishment_bin: "REPL-01",
      expected_lead_time_days: 7,
      replenishment_period_days: 30
    })
  });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.updated, true);
});

test("allocates shipment quantities from the earliest-expiring lot first", async () => {
  const suffix = Date.now();
  const receiving = await request("/api/v1/receiving", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      supplier: "اختبار FEFO",
      lines: [{
        product_code: "MED-3365",
        lot: `LT-FEFO-EARLY-${suffix}`,
        expiry: "2026-01-02",
        quantity: 2
      }]
    })
  });
  assert.equal(receiving.status, 201);
  const completed = await request(`/api/v1/receiving/${receiving.body.id}/complete`, {
    method: "POST"
  });
  assert.equal(completed.status, 200);

  const shipment = await request("/api/v1/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "اختبار FEFO",
      lines: [{ product_code: "MED-3365", quantity: 1 }]
    })
  });
  assert.equal(shipment.status, 201);

  const shipped = await request(`/api/v1/shipments/${shipment.body.id}/ship`, {
    method: "POST"
  });
  assert.equal(shipped.status, 200);

  const pool = new Pool({
    host: "127.0.0.1",
    port: 54329,
    database: "makhzan",
    user: "makhzan"
  });
  try {
    const result = await pool.query(`
      SELECT l.lot_number
      FROM shipment_line sl
      JOIN shipment_record sr ON sr.id = sl.shipment_id
      JOIN lot l ON l.id = sl.lot_id
      WHERE sr.reference = $1
    `, [shipment.body.id]);
    assert.equal(result.rows[0].lot_number, `LT-FEFO-EARLY-${suffix}`);
  } finally {
    await pool.end();
  }
});
