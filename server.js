const path = require("node:path");
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const crypto = require("node:crypto");

const app = express();
const port = Number(process.env.PORT || 4173);

const pool = new Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 54329),
  database: process.env.PGDATABASE || "makhzan",
  user: process.env.PGUSER || "makhzan",
  password: process.env.PGPASSWORD || undefined
});

const sessions = new Map();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, encoded) {
  const [algorithm, salt, hash] = String(encoded).split(":");
  if (algorithm !== "scrypt" || !salt || !hash) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function authenticate(request, response, next) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const session = sessions.get(token);
  if (!session) {
    return response.status(401).json({
      code: "AUTH_REQUIRED",
      message: "يجب تسجيل الدخول"
    });
  }
  request.user = session;
  next();
}

function authorize(...roles) {
  return (request, response, next) => {
    if (!roles.includes(request.user.role_name)) {
      return response.status(403).json({
        code: "FORBIDDEN",
        message: "ليس لديك صلاحية لتنفيذ هذا الإجراء"
      });
    }
    next();
  };
}

app.use(cors());
app.use(express.json());

async function ensureDatabase() {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
  `);

  const fs = require("node:fs");
  const migration = fs.readFileSync(path.join(__dirname, "migrations", "001_initial.sql"), "utf8");
  await pool.query(migration);

  const userCount = await pool.query("SELECT COUNT(*)::int AS count FROM app_user");
  if (userCount.rows[0].count === 0) {
    await pool.query(`
      INSERT INTO app_user (username, display_name, password_hash, role_name, facility_scope)
      VALUES
        ($1, 'مدير النظام', $2, 'admin', 'all'),
        ($3, 'موظف المستودع', $4, 'warehouse', 'main'),
        ($5, 'مراجع مخزون', $6, 'viewer', 'main')
    `, [
      "admin",
      hashPassword(process.env.ADMIN_PASSWORD || "admin123"),
      "warehouse",
      hashPassword(process.env.WAREHOUSE_PASSWORD || "warehouse123"),
      "viewer",
      hashPassword(process.env.VIEWER_PASSWORD || "viewer123")
    ]);
  }

  const count = await pool.query("SELECT COUNT(*)::int AS count FROM product");
  if (count.rows[0].count === 0) {
    const seed = [
      ["MED-1042", "قناع N95 طبي", "مستلزمات الوقاية", "LT-24091", "2027-03-31", 2840],
      ["MED-2218", "قفازات فحص نتريل", "مستلزمات الوقاية", "LT-24104", "2026-11-30", 1200],
      ["MED-3365", "محلول ملحي 500 مل", "سوائل وريدية", "LT-23882", "2026-08-15", 186],
      ["MED-4091", "ضمادات شاش معقمة", "العناية بالجروح", "LT-24012", "2027-01-20", 760],
      ["MED-5107", "حقن سيولة بلاستيك", "المواد الطبية", "LT-23944", "2026-09-10", 94],
      ["MED-6224", "قفازات جراحية معقمة", "الغرفة الجراحية", "LT-24130", "2027-05-18", 342]
    ];
    for (const [code, name, category, lotNumber, expiryDate, quantity] of seed) {
      await seedProduct(code, name, category, lotNumber, expiryDate, quantity);
    }
  }

  const receivingCount = await pool.query("SELECT COUNT(*)::int AS count FROM receiving_record");
  if (receivingCount.rows[0].count === 0) {
    await pool.query(`
      INSERT INTO receiving_record (reference, supplier_name, line_count, status)
      VALUES
        ('REC-1048', 'مجموعة الرعاية', 12, 'receiving'),
        ('REC-1047', 'التغذية الطبية', 8, 'partial'),
        ('REC-1044', 'الطب العربي', 21, 'waiting')
    `);
    await pool.query(`
      WITH receiving AS (
        SELECT id FROM receiving_record WHERE reference = 'REC-1048'
      ),
      product AS (
        SELECT id FROM product WHERE code = 'MED-1042'
      ),
      lot AS (
        INSERT INTO lot (product_id, lot_number, expiry_date)
        SELECT id, 'LT-1048', '2027-12-31' FROM product
        ON CONFLICT (product_id, lot_number) DO UPDATE SET expiry_date = EXCLUDED.expiry_date
        RETURNING id, product_id
      )
      INSERT INTO receiving_line
        (receiving_id, product_id, lot_id, quantity_expected, quantity_received, status)
      SELECT receiving.id, lot.product_id, lot.id, 12, 12, 'waiting'
      FROM receiving, lot
    `);
  }

  const shipmentCount = await pool.query("SELECT COUNT(*)::int AS count FROM shipment_record");
  if (shipmentCount.rows[0].count === 0) {
    await pool.query(`
      INSERT INTO shipment_record (reference, destination_name, line_count, status)
      VALUES
        ('SH-5821', 'مركز الرعاية الشمالي', 14, 'ready'),
        ('SH-5818', 'عيادة الجزيرة', 6, 'picking'),
        ('SH-5812', 'مستشفى المركز', 31, 'shipped')
    `);
  }

  const levelCount = await pool.query("SELECT COUNT(*)::int AS count FROM inventory_level");
  if (levelCount.rows[0].count === 0) {
    await pool.query(`
      INSERT INTO inventory_level
        (product_id, status, preferred_bin, replenishment_bin, min_quantity, reorder_quantity, max_quantity, expected_lead_time_days, replenishment_period_days)
      SELECT id,
             'supported',
             CASE WHEN code = 'MED-1042' THEN 'A-01'
                  WHEN code = 'MED-3365' THEN 'C-04'
                  ELSE 'B-01' END,
             'REPL-01',
             CASE WHEN code IN ('MED-3365', 'MED-5107') THEN 200 ELSE 300 END,
             CASE WHEN code IN ('MED-3365', 'MED-5107') THEN 300 ELSE 500 END,
             CASE WHEN code IN ('MED-3365', 'MED-5107') THEN 1000 ELSE 3000 END,
             7,
             30
      FROM product
      ON CONFLICT (product_id) DO NOTHING
    `);
  }
}

async function seedProduct(code, name, category, lotNumber, expiryDate, quantity) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const product = await client.query(
      `INSERT INTO product (code, name, category)
       VALUES ($1, $2, $3)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [code, name, category]
    );
    const productId = product.rows[0].id;
    const lot = await client.query(
      `INSERT INTO lot (product_id, lot_number, expiry_date)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, lot_number) DO UPDATE SET expiry_date = EXCLUDED.expiry_date
       RETURNING id`,
      [productId, lotNumber, expiryDate]
    );
    const lotId = lot.rows[0].id;
    await client.query(
      `INSERT INTO inventory_item (product_id, lot_id, quantity, available_quantity)
       VALUES ($1, $2, $3, $3)
       ON CONFLICT (product_id, lot_id)
       DO UPDATE SET quantity = EXCLUDED.quantity,
                     available_quantity = EXCLUDED.available_quantity,
                     updated_at = NOW()`,
      [productId, lotId, quantity]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

app.post("/api/v1/auth/login", async (request, response, next) => {
  const username = String(request.body.username || "").trim().toLowerCase();
  const password = String(request.body.password || "");
  if (!username || !password) {
    return response.status(422).json({
      code: "INVALID_LOGIN",
      message: "اسم المستخدم وكلمة المرور مطلوبان"
    });
  }
  try {
    const result = await pool.query(`
      SELECT id, username, display_name, password_hash, role_name, facility_scope, status
      FROM app_user
      WHERE username = $1
    `, [username]);
    if (!result.rowCount
      || result.rows[0].status !== "active"
      || !verifyPassword(password, result.rows[0].password_hash)) {
      return response.status(401).json({
        code: "INVALID_CREDENTIALS",
        message: "اسم المستخدم أو كلمة المرور غير صحيحة"
      });
    }
    const user = result.rows[0];
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      role_name: user.role_name,
      facility_scope: user.facility_scope
    });
    response.json({
      token,
      user: sessions.get(token)
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/auth/me", authenticate, (request, response) => {
  response.json({ user: request.user });
});

app.post("/api/v1/auth/logout", authenticate, (request, response) => {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  sessions.delete(token);
  response.status(204).send();
});

app.get("/api/v1/products", authenticate, async (request, response, next) => {
  try {
    const result = await pool.query(`
      SELECT p.code, p.name, p.category, p.unit,
             l.lot_number AS lot, l.expiry_date::text AS expiry,
             COALESCE(SUM(i.available_quantity), 0)::text AS quantity
      FROM product p
      LEFT JOIN inventory_item i ON i.product_id = p.id
      LEFT JOIN LATERAL (
        SELECT lot_number, expiry_date
        FROM lot
        WHERE lot.product_id = p.id
        ORDER BY expiry_date NULLS LAST, lot_number
        LIMIT 1
      ) l ON TRUE
      WHERE p.status = 'active'
      GROUP BY p.id, p.code, p.name, p.category, p.unit, p.created_at,
               l.lot_number, l.expiry_date
      ORDER BY p.created_at DESC
    `);
    response.json(result.rows.map(row => ({
      ...row,
      quantity: Number(row.quantity)
    })));
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/products", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const { code, name, category, quantity = 0, lot, expiry } = request.body;
  if (!code || !name || !category || !lot || !expiry) {
    return response.status(422).json({
      code: "INVALID_PRODUCT",
      message: "رمز الصنف واسم الصنف والتصنيف والدفعة وتاريخ الانتهاء مطلوبة"
    });
  }
  try {
    await seedProduct(code.trim().toUpperCase(), name.trim(), category, lot.trim().toUpperCase(), expiry, Number(quantity));
    const product = await pool.query(`
      SELECT p.code, p.name, p.category, p.unit,
             l.lot_number AS lot, l.expiry_date::text AS expiry,
             i.available_quantity::text AS quantity
      FROM product p
      JOIN inventory_item i ON i.product_id = p.id
      JOIN lot l ON l.id = i.lot_id
      WHERE p.code = $1`,
      [code.trim().toUpperCase()]
    );
    response.status(201).json({
      ...product.rows[0],
      quantity: Number(product.rows[0].quantity)
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/products/:code/adjust", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const code = request.params.code.trim().toUpperCase();
  const quantity = Number(request.body.quantity);
  const reasonCode = request.body.reason_code || "correction";
  const comment = request.body.comment || null;
  const idempotencyKey = request.body.idempotency_key || null;
  if (!Number.isFinite(quantity) || quantity < 0) {
    return response.status(422).json({
      code: "INVALID_QUANTITY",
      message: "الكمية يجب أن تكون رقمًا لا يقل عن صفر"
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (idempotencyKey) {
      const existing = await client.query(
        "SELECT 1 FROM inventory_transaction WHERE idempotency_key = $1",
        [idempotencyKey]
      );
      if (existing.rowCount) {
        await client.query("ROLLBACK");
        return response.status(409).json({
          code: "IDEMPOTENCY_CONFLICT",
          message: "تم تنفيذ هذا التعديل مسبقًا"
        });
      }
    }
    const item = await client.query(`
      SELECT p.id AS product_id, i.id AS inventory_id, i.lot_id, i.available_quantity
      FROM product p
      JOIN inventory_item i ON i.product_id = p.id
      WHERE p.code = $1
      FOR UPDATE`,
      [code]
    );
    if (!item.rowCount) {
      await client.query("ROLLBACK");
      return response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "الصنف غير موجود"
      });
    }
    const row = item.rows[0];
    const delta = quantity - Number(row.available_quantity);
    await client.query(
      `UPDATE inventory_item
       SET quantity = $1, available_quantity = $1, reserved_quantity = 0,
           version = version + 1, updated_at = NOW()
       WHERE id = $2`,
      [quantity, row.inventory_id]
    );
    await client.query(
      `INSERT INTO inventory_transaction
       (transaction_type, reason_code, product_id, lot_id, quantity, actor_name, comment, idempotency_key)
       VALUES ('adjustment', $1, $2, $3, $4, 'سلمان أحمد', $5, $6)`,
      [reasonCode, row.product_id, row.lot_id, delta, comment, idempotencyKey]
    );
    await client.query("COMMIT");
    response.json({
      code,
      quantity,
      delta,
      transaction_type: "adjustment"
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

app.get("/api/v1/receiving", authenticate, async (request, response, next) => {
  try {
    const result = await pool.query(`
      SELECT reference AS id, supplier_name AS supplier,
             line_count AS lines, status,
             CASE WHEN status = 'complete' THEN 'مكتمل'
                  WHEN status = 'partial' THEN 'مكتمل جزئيًا'
                  WHEN status = 'receiving' THEN 'قيد الاستلام'
                  ELSE 'بانتظار التحقق' END AS status_label,
             expected_at
      FROM receiving_record
      ORDER BY created_at DESC
    `);
    response.json(result.rows.map(row => ({
      ...row,
      date: row.status === 'complete' ? 'اليوم' : 'اليوم، 09:30'
    })));
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/receiving", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const supplier = String(request.body.supplier || "").trim();
  const lines = Array.isArray(request.body.lines) ? request.body.lines : [];
  if (!supplier || lines.length === 0) {
    return response.status(422).json({
      code: "INVALID_RECEIVING",
      message: "المورد وأحد الأصناف على الأقل مطلوبان"
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const line of lines) {
      if (!line.product_code || !line.lot || !line.expiry || Number(line.quantity) <= 0) {
        throw Object.assign(new Error("INVALID_RECEIVING_LINE"), { statusCode: 422 });
      }
    }
    const referenceResult = await client.query(
      "SELECT COALESCE(MAX(NULLIF(regexp_replace(reference, '[^0-9]', '', 'g'), '')::bigint), 1043) + 1 AS next_reference FROM receiving_record"
    );
    const reference = `REC-${referenceResult.rows[0].next_reference}`;
    const receiving = await client.query(
      `INSERT INTO receiving_record (reference, supplier_name, line_count, status)
       VALUES ($1, $2, $3, 'receiving')
       RETURNING id, reference`,
      [reference, supplier, lines.length]
    );
    const receivingId = receiving.rows[0].id;

    for (const line of lines) {
      const product = await client.query(
        "SELECT id FROM product WHERE code = $1 AND status = 'active'",
        [String(line.product_code).trim().toUpperCase()]
      );
      if (!product.rowCount) {
        throw Object.assign(new Error("PRODUCT_NOT_FOUND"), { statusCode: 404 });
      }
      const productId = product.rows[0].id;
      const lot = await client.query(
        `INSERT INTO lot (product_id, lot_number, expiry_date)
         VALUES ($1, $2, $3)
         ON CONFLICT (product_id, lot_number)
         DO UPDATE SET expiry_date = EXCLUDED.expiry_date
         RETURNING id`,
        [productId, String(line.lot).trim().toUpperCase(), line.expiry]
      );
      await client.query(
        `INSERT INTO receiving_line
         (receiving_id, product_id, lot_id, quantity_expected, quantity_received)
         VALUES ($1, $2, $3, $4, $4)`,
        [receivingId, productId, lot.rows[0].id, Number(line.quantity)]
      );
    }
    await client.query("COMMIT");
    response.status(201).json({
      id: receiving.rows[0].reference,
      supplier,
      lines: lines.length,
      status: "receiving",
      status_label: "قيد الاستلام",
      date: "اليوم"
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.statusCode === 422) {
      response.status(422).json({
        code: "INVALID_RECEIVING_LINE",
        message: "بيانات سطر الاستلام غير كاملة"
      });
    } else if (error.statusCode === 404) {
      response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "أحد رموز الأصناف غير موجود"
      });
    } else {
      next(error);
    }
  } finally {
    client.release();
  }
});

app.post("/api/v1/receiving/:reference/complete", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const reference = request.params.reference.trim().toUpperCase();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const receiving = await client.query(
      "SELECT id, status FROM receiving_record WHERE reference = $1 FOR UPDATE",
      [reference]
    );
    if (!receiving.rowCount) {
      await client.query("ROLLBACK");
      return response.status(404).json({
        code: "RECEIVING_NOT_FOUND",
        message: "الاستلام غير موجود"
      });
    }
    if (receiving.rows[0].status === "complete") {
      await client.query("ROLLBACK");
      return response.status(409).json({
        code: "RECEIVING_COMPLETE",
        message: "تم إيداع هذا الاستلام مسبقًا"
      });
    }
    const receivingId = receiving.rows[0].id;
    const lines = await client.query(
      `SELECT id, product_id, lot_id, quantity_received
       FROM receiving_line
       WHERE receiving_id = $1
       FOR UPDATE`,
      [receivingId]
    );
    if (!lines.rowCount) {
      await client.query("ROLLBACK");
      return response.status(422).json({
        code: "NO_RECEIVING_LINES",
        message: "لا توجد أصناف مسجلة في الاستلام"
      });
    }

    for (const line of lines.rows) {
      const quantity = Number(line.quantity_received);
      await client.query(
        `INSERT INTO inventory_item (product_id, lot_id, quantity, available_quantity)
         VALUES ($1, $2, $3, $3)
         ON CONFLICT (product_id, lot_id)
         DO UPDATE SET
           quantity = inventory_item.quantity + EXCLUDED.quantity,
           available_quantity = inventory_item.available_quantity + EXCLUDED.available_quantity,
           version = inventory_item.version + 1,
           updated_at = NOW()`,
        [line.product_id, line.lot_id, quantity]
      );
      await client.query(
        `INSERT INTO inventory_transaction
         (transaction_type, reason_code, product_id, lot_id, quantity, actor_name, comment, idempotency_key)
         VALUES ('receipt', 'received', $1, $2, $3, 'سلمان أحمد', $4, $5)`,
        [
          line.product_id,
          line.lot_id,
          quantity,
          `إيداع استلام ${reference}`,
          `receipt-${reference}-${line.id}`
        ]
      );
      await client.query(
        `UPDATE receiving_line
         SET quantity_received = $1, status = 'complete'
         WHERE id = $2`,
        [quantity, line.id]
      );
    }
    await client.query(
      "UPDATE receiving_record SET status = 'complete' WHERE id = $1",
      [receivingId]
    );
    await client.query("COMMIT");
    response.json({
      id: reference,
      status: "complete",
      status_label: "مكتمل",
      lines_posted: lines.rowCount
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

app.get("/api/v1/dashboard", authenticate, async (request, response, next) => {
  try {
    const [inventory, receiving, shipments, expiring, levels, chart, transactions] = await Promise.all([
      pool.query(`
        SELECT COALESCE(SUM(i.available_quantity), 0)::text AS units
        FROM inventory_item i
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count
        FROM receiving_record
        WHERE status <> 'complete'
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count
        FROM shipment_record
        WHERE status IN ('draft', 'picking', 'ready')
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count
        FROM lot l
        JOIN inventory_item i ON i.lot_id = l.id
        WHERE l.expiry_date IS NOT NULL
          AND l.expiry_date <= CURRENT_DATE + INTERVAL '90 days'
          AND i.available_quantity > 0
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count
        FROM product p
        LEFT JOIN inventory_level il ON il.product_id = p.id
        LEFT JOIN inventory_item i ON i.product_id = p.id
        WHERE p.status = 'active'
        GROUP BY p.id, il.reorder_quantity
        HAVING COALESCE(SUM(i.available_quantity), 0) <= COALESCE(il.reorder_quantity, 300)
      `),
      pool.query(`
        SELECT day::date AS day,
               COALESCE(SUM(CASE WHEN it.quantity > 0 THEN it.quantity ELSE 0 END), 0)::text AS inbound,
               COALESCE(SUM(CASE WHEN it.quantity < 0 THEN ABS(it.quantity) ELSE 0 END), 0)::text AS outbound
        FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') AS day
        LEFT JOIN inventory_transaction it
          ON it.occurred_at::date = day::date
        GROUP BY day::date
        ORDER BY day::date
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count
        FROM inventory_transaction
      `)
    ]);

    response.json({
      units: Number(inventory.rows[0].units),
      pending_receiving: receiving.rows[0].count,
      active_shipments: shipments.rows[0].count,
      expiring_lots: expiring.rows[0].count,
      low_stock_items: levels.rows.length,
      transaction_count: transactions.rows[0].count,
      chart: chart.rows.map(row => ({
        day: row.day,
        inbound: Number(row.inbound),
        outbound: Number(row.outbound)
      }))
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/inventory-levels", authenticate, async (request, response, next) => {
  try {
    const result = await pool.query(`
      SELECT p.code, p.name,
             il.status, il.preferred_bin, il.replenishment_bin,
             il.min_quantity::text AS min_quantity,
             il.reorder_quantity::text AS reorder_quantity,
             il.max_quantity::text AS max_quantity,
             il.expected_lead_time_days,
             il.replenishment_period_days,
             COALESCE(SUM(i.available_quantity), 0)::text AS available_quantity
      FROM product p
      LEFT JOIN inventory_level il ON il.product_id = p.id
      LEFT JOIN inventory_item i ON i.product_id = p.id
      WHERE p.status = 'active'
      GROUP BY p.id, p.code, p.name, il.status, il.preferred_bin,
               il.replenishment_bin, il.min_quantity, il.reorder_quantity,
               il.max_quantity, il.expected_lead_time_days,
               il.replenishment_period_days
      ORDER BY p.code
    `);
    response.json(result.rows.map(row => ({
      ...row,
      min_quantity: Number(row.min_quantity),
      reorder_quantity: Number(row.reorder_quantity),
      max_quantity: Number(row.max_quantity),
      available_quantity: Number(row.available_quantity)
    })));
  } catch (error) {
    next(error);
  }
});

app.put("/api/v1/inventory-levels/:code", authenticate, authorize("admin"), async (request, response, next) => {
  const code = request.params.code.trim().toUpperCase();
  const fields = request.body;
  const minQuantity = Number(fields.min_quantity);
  const reorderQuantity = Number(fields.reorder_quantity);
  const maxQuantity = Number(fields.max_quantity);
  if (![minQuantity, reorderQuantity, maxQuantity].every(Number.isFinite)
    || minQuantity < 0
    || reorderQuantity < 0
    || maxQuantity < reorderQuantity) {
    return response.status(422).json({
      code: "INVALID_INVENTORY_LEVEL",
      message: "حدود إعادة الطلب غير متسقة"
    });
  }

  try {
    const result = await pool.query(`
      INSERT INTO inventory_level
        (product_id, status, preferred_bin, replenishment_bin, min_quantity,
         reorder_quantity, max_quantity, expected_lead_time_days,
         replenishment_period_days)
      SELECT id, 'supported', $2, $3, $4, $5, $6, $7, $8
      FROM product
      WHERE code = $1
      ON CONFLICT (product_id)
      DO UPDATE SET
        preferred_bin = EXCLUDED.preferred_bin,
        replenishment_bin = EXCLUDED.replenishment_bin,
        min_quantity = EXCLUDED.min_quantity,
        reorder_quantity = EXCLUDED.reorder_quantity,
        max_quantity = EXCLUDED.max_quantity,
        expected_lead_time_days = EXCLUDED.expected_lead_time_days,
        replenishment_period_days = EXCLUDED.replenishment_period_days,
        updated_at = NOW()
      RETURNING id
    `, [
      code,
      String(fields.preferred_bin || ""),
      String(fields.replenishment_bin || ""),
      minQuantity,
      reorderQuantity,
      maxQuantity,
      Number(fields.expected_lead_time_days || 0),
      Number(fields.replenishment_period_days || 30)
    ]);
    if (!result.rowCount) {
      return response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "الصنف غير موجود"
      });
    }
    response.json({ code, updated: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/shipments", authenticate, async (request, response, next) => {
  try {
    const result = await pool.query(`
      SELECT reference AS id, destination_name AS destination,
             line_count AS lines, status,
             CASE WHEN status = 'shipped' THEN 'تم الشحن'
                  WHEN status = 'ready' THEN 'جاهزة للشحن'
                  WHEN status = 'picking' THEN 'قيد التجهيز'
                  ELSE 'مسودة' END AS status_label
      FROM shipment_record
      ORDER BY created_at DESC
    `);
    response.json(result.rows.map(row => ({
      ...row,
      date: row.status === 'shipped' ? 'أمس' : 'اليوم'
    })));
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/shipments", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const destination = String(request.body.destination || "").trim();
  const lines = Array.isArray(request.body.lines) ? request.body.lines : [];
  if (!destination || lines.length === 0) {
    return response.status(422).json({
      code: "INVALID_SHIPMENT",
      message: "الوجهة وأحد الأصناف على الأقل مطلوبان"
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const line of lines) {
      if (!line.product_code || Number(line.quantity) <= 0) {
        throw Object.assign(new Error("INVALID_SHIPMENT_LINE"), { statusCode: 422 });
      }
    }
    const referenceResult = await client.query(
      "SELECT COALESCE(MAX(NULLIF(regexp_replace(reference, '[^0-9]', '', 'g'), '')::bigint), 5811) + 1 AS next_reference FROM shipment_record"
    );
    const reference = `SH-${referenceResult.rows[0].next_reference}`;
    const shipment = await client.query(
      `INSERT INTO shipment_record (reference, destination_name, line_count, status)
       VALUES ($1, $2, $3, 'ready')
       RETURNING id, reference`,
      [reference, destination, lines.length]
    );
    const shipmentId = shipment.rows[0].id;

    for (const line of lines) {
      const product = await client.query(
        "SELECT id FROM product WHERE code = $1 AND status = 'active'",
        [String(line.product_code).trim().toUpperCase()]
      );
      if (!product.rowCount) {
        throw Object.assign(new Error("PRODUCT_NOT_FOUND"), { statusCode: 404 });
      }
      const productId = product.rows[0].id;
      const requestedQuantity = Number(line.quantity);
      const lots = await client.query(
        `SELECT i.id, i.lot_id, i.available_quantity, l.lot_number, l.expiry_date
         FROM inventory_item i
         JOIN lot l ON l.id = i.lot_id
         WHERE i.product_id = $1
           AND i.available_quantity > 0
         ORDER BY l.expiry_date ASC NULLS LAST, i.updated_at ASC`,
        [productId]
      );
      let remaining = requestedQuantity;
      const allocations = [];
      for (const lot of lots.rows) {
        if (remaining <= 0) break;
        const picked = Math.min(remaining, Number(lot.available_quantity));
        allocations.push({ lotId: lot.lot_id, picked });
        remaining -= picked;
      }
      if (remaining > 0) {
        throw Object.assign(new Error("INSUFFICIENT_STOCK"), { statusCode: 409 });
      }
      for (const allocation of allocations) {
        await client.query(
          `INSERT INTO shipment_line
           (shipment_id, product_id, lot_id, quantity_requested, quantity_picked, status)
           VALUES ($1, $2, $3, $4, $4, 'complete')`,
          [shipmentId, productId, allocation.lotId, allocation.picked]
        );
      }
    }
    await client.query("COMMIT");
    response.status(201).json({
      id: shipment.rows[0].reference,
      destination,
      lines: lines.length,
      status: "ready",
      status_label: "جاهزة للشحن",
      date: "اليوم"
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.statusCode === 422) {
      response.status(422).json({
        code: "INVALID_SHIPMENT_LINE",
        message: "بيانات شحنة الصنف غير كاملة"
      });
    } else if (error.statusCode === 404) {
      response.status(404).json({
        code: "PRODUCT_NOT_FOUND",
        message: "أحد رموز أصناف الشحنة غير موجود"
      });
    } else if (error.statusCode === 409) {
      if (error.message === "INSUFFICIENT_STOCK") {
        response.status(409).json({
          code: "INSUFFICIENT_STOCK",
          message: "الكمية المتاحة لا تكفي للتجهيز حسب الدفعات المتاحة"
        });
      } else {
        response.status(409).json({
          code: "NO_AVAILABLE_LOT",
          message: "لا توجد دفعة متاحة لتجهيز أحد أصناف الشحنة"
        });
      }
    } else {
      next(error);
    }
  } finally {
    client.release();
  }
});

app.post("/api/v1/shipments/:reference/ship", authenticate, authorize("admin", "warehouse"), async (request, response, next) => {
  const reference = request.params.reference.trim().toUpperCase();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const shipment = await client.query(
      "SELECT id, status FROM shipment_record WHERE reference = $1 FOR UPDATE",
      [reference]
    );
    if (!shipment.rowCount) {
      await client.query("ROLLBACK");
      return response.status(404).json({
        code: "SHIPMENT_NOT_FOUND",
        message: "الشحنة غير موجودة"
      });
    }
    if (shipment.rows[0].status === "shipped") {
      await client.query("ROLLBACK");
      return response.status(409).json({
        code: "SHIPMENT_SHIPPED",
        message: "تم شحن هذه الشحنة مسبقًا"
      });
    }
    const shipmentId = shipment.rows[0].id;
    const lines = await client.query(
      `SELECT id, product_id, lot_id, quantity_picked
       FROM shipment_line
       WHERE shipment_id = $1
       FOR UPDATE`,
      [shipmentId]
    );
    if (!lines.rowCount) {
      await client.query("ROLLBACK");
      return response.status(422).json({
        code: "NO_SHIPMENT_LINES",
        message: "لا توجد أصناف مسجلة في الشحنة"
      });
    }

    for (const line of lines.rows) {
      const quantity = Number(line.quantity_picked);
      const inventory = await client.query(
        `SELECT id, available_quantity
         FROM inventory_item
         WHERE product_id = $1 AND lot_id = $2
         FOR UPDATE`,
        [line.product_id, line.lot_id]
      );
      if (!inventory.rowCount || Number(inventory.rows[0].available_quantity) < quantity) {
        await client.query("ROLLBACK");
        return response.status(409).json({
          code: "INSUFFICIENT_STOCK",
          message: "الكمية المتاحة لا تكفي لشحن أحد الأصناف"
        });
      }
      await client.query(
        `UPDATE inventory_item
         SET quantity = quantity - $1,
             available_quantity = available_quantity - $1,
             reserved_quantity = GREATEST(reserved_quantity - $1, 0),
             version = version + 1,
             updated_at = NOW()
         WHERE id = $2`,
        [quantity, inventory.rows[0].id]
      );
      await client.query(
        `INSERT INTO inventory_transaction
         (transaction_type, reason_code, product_id, lot_id, quantity, actor_name, comment, idempotency_key)
         VALUES ('shipment', 'shipped', $1, $2, $3, 'سلمان أحمد', $4, $5)`,
        [
          line.product_id,
          line.lot_id,
          -quantity,
          `شحن ${reference}`,
          `shipment-${reference}-${line.id}`
        ]
      );
    }
    await client.query(
      "UPDATE shipment_record SET status = 'shipped', ship_at = NOW() WHERE id = $1",
      [shipmentId]
    );
    await client.query("COMMIT");
    response.json({
      id: reference,
      status: "shipped",
      status_label: "تم الشحن",
      lines_posted: lines.rowCount
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

app.use(express.static(__dirname));

app.use((error, request, response, next) => {
  console.error(error);
  const duplicate = error && error.code === "23505";
  response.status(duplicate ? 409 : 500).json({
    code: duplicate ? "DUPLICATE_RESOURCE" : "INTERNAL_ERROR",
    message: duplicate ? "يوجد سجل مطابق بالفعل" : "تعذر تنفيذ الطلب"
  });
});

ensureDatabase()
  .then(() => {
    app.listen(port, "127.0.0.1", () => {
      console.log(`Makhzan API listening on http://127.0.0.1:${port}`);
    });
  })
  .catch(error => {
    console.error("Database initialization failed", error);
    process.exit(1);
  });
