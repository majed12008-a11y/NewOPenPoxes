const inventorySeed = [
  { code: "MED-1042", name: "قناع N95 طبي", category: "مستلزمات الوقاية", lot: "LT-24091", expiry: "2027-03-31", quantity: 2840, unit: "علبة" },
  { code: "MED-2218", name: "قفازات فحص نتريل", category: "مستلزمات الوقاية", lot: "LT-24104", expiry: "2026-11-30", quantity: 1200, unit: "علبة" },
  { code: "MED-3365", name: "محلول ملحي 500 مل", category: "سوائل وريدية", lot: "LT-23882", expiry: "2026-08-15", quantity: 186, unit: "زجاجة" },
  { code: "MED-4091", name: "ضمادات شاش معقمة", category: "العناية بالجروح", lot: "LT-24012", expiry: "2027-01-20", quantity: 760, unit: "حزمة" },
  { code: "MED-5107", name: "حقن سيولة بلاستيك", category: "المواد الطبية", lot: "LT-23944", expiry: "2026-09-10", quantity: 94, unit: "علبة" },
  { code: "MED-6224", name: "قفازات جراحية معقمة", category: "الغرفة الجراحية", lot: "LT-24130", expiry: "2027-05-18", quantity: 342, unit: "زوج" }
];

const state = {
  view: "dashboard",
  token: localStorage.getItem("makhzan-token") || "",
  user: JSON.parse(localStorage.getItem("makhzan-user") || "null"),
  inventory: [],
  dashboard: null,
  inventoryLevels: [],
  receiving: [
    { id: "REC-1048", supplier: "مجموعة الرعاية", date: "اليوم، 09:30", lines: 12, status: "قيد الاستلام" },
    { id: "REC-1047", supplier: "التغذية الطبية", date: "اليوم، 08:10", lines: 8, status: "مكتمل جزئيًا" },
    { id: "REC-1044", supplier: "الطب العربي", date: "أمس، 14:45", lines: 21, status: "بانتظار التحقق" }
  ],
  shipments: [
    { id: "SH-5821", destination: "مركز الرعاية الشمالي", date: "اليوم", lines: 14, status: "جاهزة للشحن" },
    { id: "SH-5818", destination: "عيادة الجزيرة", date: "اليوم", lines: 6, status: "قيد التجهيز" },
    { id: "SH-5812", destination: "مستشفى المركز", date: "أمس", lines: 31, status: "تم الشحن" }
  ]
};

function authHeaders(headers = {}) {
  return {
    ...headers,
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {})
  };
}

async function authFetch(url, options = {}) {
  const headers = authHeaders(options.headers || {});
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    state.token = "";
    state.user = null;
    localStorage.removeItem("makhzan-token");
    localStorage.removeItem("makhzan-user");
  }
  return response;
}

async function loadInventory() {
  try {
    const [productsResponse, receivingResponse, shipmentsResponse, dashboardResponse, levelsResponse] = await Promise.all([
      authFetch("/api/v1/products"),
      authFetch("/api/v1/receiving"),
      authFetch("/api/v1/shipments"),
      authFetch("/api/v1/dashboard"),
      authFetch("/api/v1/inventory-levels")
    ]);
    if (!productsResponse.ok || !receivingResponse.ok || !shipmentsResponse.ok
      || !dashboardResponse.ok || !levelsResponse.ok) {
      throw new Error("Application API failed");
    }
    state.inventory = await productsResponse.json();
    state.receiving = await receivingResponse.json();
    state.shipments = await shipmentsResponse.json();
    state.dashboard = await dashboardResponse.json();
    state.inventoryLevels = await levelsResponse.json();
  } catch {
    state.inventory = inventorySeed;
  }
  renderView(state.view);
}

function icon(name) {
  const icons = {
    box: '<svg viewBox="0 0 24 24"><path d="m3 7 9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10"/></svg>',
    alert: '<svg viewBox="0 0 24 24"><path d="M12 3 2.8 20h18.4L12 3Zm0 6v5m0 3v.1"/></svg>',
    truck: '<svg viewBox="0 0 24 24"><path d="M3 6h11v11H3V6Zm11 4h4l3 3v4h-7v-7ZM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c.7-4 3.4-6 8-6s7.3 2 8 6"/></svg>'
  };
  return `<span class="metric-icon">${icons[name]}</span>`;
}

function pageHeader(title, subtitle, actions = "") {
  return `
    <div class="page-header">
      <div><h1>${title}</h1><p>${subtitle}</p></div>
      <div class="header-actions">${actions}</div>
    </div>
  `;
}

function dashboardView() {
  const summary = state.dashboard || {
    units: state.inventory.reduce((sum, item) => sum + item.quantity, 0),
    low_stock_items: state.inventory.filter(item => item.quantity < 300).length,
    active_shipments: state.shipments.filter(item => item.status !== "shipped").length,
    pending_receiving: state.receiving.filter(item => item.status !== "complete").length,
    expiring_lots: 0,
    transaction_count: 0,
    chart: []
  };
  const lowestItem = [...state.inventory].sort((a, b) => a.quantity - b.quantity)[0];
  const chart = summary.chart && summary.chart.length
    ? summary.chart
    : [
        { day: "Sat", inbound: 48, outbound: 35 },
        { day: "Sun", inbound: 62, outbound: 44 },
        { day: "Mon", inbound: 54, outbound: 49 },
        { day: "Tue", inbound: 78, outbound: 52 },
        { day: "Wed", inbound: 68, outbound: 57 },
        { day: "Thu", inbound: 92, outbound: 61 },
        { day: "Fri", inbound: 74, outbound: 55 }
      ];
  const maxMovement = Math.max(...chart.map(row => Number(row.inbound) + Number(row.outbound)), 1);
  return `
    ${pageHeader("صباح الخير، سلمان", "هذا ما يحدث في مستودعك اليوم", '<button class="button" data-action="export">تصدير تقرير</button><button class="button primary" data-action="receive">استلام جديد</button>')}
    <div class="metrics">
      <article class="metric"><div class="metric-top"><span>معاملات المخزون</span>${icon("box")}</div><strong>${Number(summary.transaction_count || 0).toLocaleString("ar-SA")}</strong><span class="metric-change up">سجل حركات مُثبت</span></article>
      <article class="metric"><div class="metric-top"><span>الوحدات المتاحة</span>${icon("box")}</div><strong>${Number(summary.units).toLocaleString("ar-SA")}</strong><span class="metric-change">عبر ${state.inventory.length} أصناف مسجلة</span></article>
      <article class="metric"><div class="metric-top"><span>تحتاج إلى إعادة طلب</span>${icon("alert")}</div><strong>${summary.low_stock_items}</strong><span class="metric-change warn">حسب حدود إعادة الطلب</span></article>
      <article class="metric"><div class="metric-top"><span>شحنات نشطة</span>${icon("truck")}</div><strong>${summary.active_shipments}</strong><span class="metric-change up">${summary.pending_receiving} استلامات قيد المتابعة</span></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-header"><h2>حركة المخزون</h2><button class="text-button" data-view-link="reports">عرض التقرير</button></div>
        <div class="stock-chart" aria-label="مخطط حركة المخزون الأسبوعية">
          ${chart.map((row, index) => {
            const movement = Number(row.inbound) + Number(row.outbound);
            const height = Math.max(12, Math.round((movement / maxMovement) * 100));
            const label = typeof row.day === "string" ? row.day.slice(0, 10) : String(row.day);
            return `<div class="chart-column"><div class="chart-bar ${index === chart.length - 1 ? "primary" : ""}" style="height:${height}%"><span>${movement}</span></div><label>${label}</label></div>`;
          }).join("")}
        </div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>تنبيهات اليوم</h2><button class="text-button">عرض الكل</button></div>
        <div class="alerts">
          <div class="alert-row"><div class="alert-dot red">!</div><div><strong>دفعات قاربت على الانتهاء</strong><span>${summary.expiring_lots} دفعات بحاجة لمراجعة خلال 90 يومًا</span></div><span class="badge danger">مهم</span></div>
          <div class="alert-row"><div class="alert-dot">↓</div><div><strong>${lowestItem ? `${lowestItem.name} منخفض` : "لا توجد نقصيات"}</strong><span>${lowestItem ? `المتاح ${lowestItem.quantity.toLocaleString("ar-SA")}` : "جميع الأصناف فوق الحد الأدنى"}</span></div><span class="badge warn">إعادة طلب</span></div>
          <div class="alert-row"><div class="alert-dot">${summary.pending_receiving}</div><div><strong>استلامات بانتظار الإيداع</strong><span>${summary.pending_receiving} استلامات تحتاج متابعة</span></div><span class="badge">متابعة</span></div>
        </div>
      </section>
    </div>
  `;
}

function inventoryView() {
  return `
    ${pageHeader("المخزون", "البحث والمراجعة والإجراءات على جميع الأصناف", '<button class="button" data-action="export">تصدير</button><button class="button primary" data-action="add-product">إضافة صنف</button>')}
    <div class="toolbar">
      <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg><input id="inventorySearch" type="search" placeholder="ابحث عن صنف أو دفعة" aria-label="بحث المخزون" /></div>
      <select class="filter" id="categoryFilter" aria-label="تصنيف المخزون"><option value="">كل التصنيفات</option><option>مستلزمات الوقاية</option><option>العناية بالجروح</option><option>المواد الطبية</option></select>
      <select class="filter" aria-label="حالة المخزون"><option>كل الحالات</option><option>متوفر</option><option>منخفض</option><option>قارِب الانتهاء</option></select>
    </div>
    <section class="panel table-panel">
      <div class="table-wrap">
        <table>
          <thead><tr><th>الصنف</th><th>التصنيف</th><th>رقم الدفعة</th><th>تاريخ الانتهاء</th><th>الكمية المتاحة</th><th>الحالة</th><th></th></tr></thead>
          <tbody id="inventoryRows"></tbody>
        </table>
      </div>
    </section>
  `;
}

function renderInventoryRows(query = "", category = "") {
  const normalized = query.trim().toLowerCase();
  const rows = state.inventory.filter(item => {
    const matchesSearch = !normalized || [item.code, item.name, item.lot, item.category].join(" ").toLowerCase().includes(normalized);
    const matchesCategory = !category || item.category === category;
    return matchesSearch && matchesCategory;
  });
  const tbody = document.querySelector("#inventoryRows");
  if (!tbody) return;
  tbody.innerHTML = rows.map((item, index) => {
    const level = state.inventoryLevels.find(row => row.code === item.code);
    const reorderQuantity = level ? Number(level.reorder_quantity) : 300;
    const status = item.quantity <= reorderQuantity ? '<span class="badge danger">منخفض</span>' : '<span class="badge">متوفر</span>';
    return `<tr data-code="${item.code}">
      <td><div class="product-cell"><div class="product-thumb">${item.name.slice(0, 1)}</div><div><strong>${item.name}</strong><span>${item.code}</span></div></div></td>
      <td>${item.category}</td><td>${item.lot}</td><td dir="ltr">${item.expiry}</td>
      <td><span class="quantity">${item.quantity.toLocaleString("ar-SA")} ${item.unit}</span></td><td>${status}</td>
      <td><button class="row-action" data-adjust="${item.code}" aria-label="تعديل ${item.name}">•••</button></td>
    </tr>`;
  }).join("") || '<tr><td colspan="7"><div class="empty-state"><div><strong>لا توجد نتائج</strong><span>جرّب عبارة بحث أخرى أو غيّر التصنيف</span></div></div></td></tr>';
}

function listView(type) {
  const isReceiving = type === "receiving";
  const items = isReceiving ? state.receiving : state.shipments;
  const title = isReceiving ? "الاستلامات" : "الشحنات";
  const subtitle = isReceiving ? "متابعة الواردات والإيداع في المواقع" : "متابعة التجهيز والشحن والتسليم";
  const action = isReceiving ? "استلام جديد" : "شحنة جديدة";
  const headers = isReceiving ? ["رقم الاستلام", "المورد", "التاريخ", "عدد الأسطر", "الحالة", "الإجراء"] : ["رقم الشحنة", "الوجهة", "التاريخ", "عدد الأسطر", "الحالة", "الإجراء"];
  return `
    ${pageHeader(title, subtitle, `<button class="button" data-action="export">تصدير</button><button class="button primary" data-action="${isReceiving ? "receive" : "shipment"}">${action}</button>`)}
    <section class="panel table-panel"><div class="table-wrap"><table><thead><tr>${headers.map(header => `<th>${header}</th>`).join("")}</tr></thead><tbody>
      ${items.map(item => {
        const label = item.status_label || item.status;
        const badge = label.includes("مكتمل") || label.includes("تم") ? '<span class="badge">مكتمل</span>' : label.includes("قيد") || label.includes("جاهزة") ? '<span class="badge warn">قيد المعالجة</span>' : '<span class="badge">انتظار</span>';
        const name = isReceiving ? item.supplier : item.destination;
        const date = item.date;
        const receivingAction = isReceiving
          ? (item.status === "complete" ? '<span class="badge">مكتمل</span>' : (item.status === "receiving" || item.status_label === "قيد الاستلام" ? `<button class="button" data-complete-receiving="${item.id}">إيداع</button>` : '<span class="badge">بانتظار</span>'))
          : "";
        const shipmentAction = isReceiving
          ? ""
          : (item.status === "shipped" ? '<span class="badge">تم الشحن</span>' : `<button class="button" data-ship="${item.id}">شحن</button>`);
        return `<tr><td><strong>${item.id}</strong></td><td>${name}</td><td>${date}</td><td>${item.lines}</td><td>${badge}</td><td>${isReceiving ? receivingAction : shipmentAction}</td></tr>`;
      }).join("")}
    </tbody></table></div></section>
  `;
}

function reportsView() {
  return `
    ${pageHeader("التقارير", "ملخصات المخزون والحركة والتوريد", '<button class="button primary" data-action="export">تصدير CSV</button>')}
    <div class="flow-grid">
      <article class="flow-card">${icon("box")}<h3>تقرير المخزون</h3><p>الكميات والدفعات والمواقع لجميع الأصناف.</p></article>
      <article class="flow-card">${icon("truck")}<h3>حركة المخزون</h3><p>الاستلامات والتحويلات والتعديلات والشحنات.</p></article>
      <article class="flow-card">${icon("alert")}<h3>قرب انتهاء الصلاحية</h3><p>الدفعات التي تحتاج إلى إجراء خلال 90 يومًا.</p></article>
    </div>
  `;
}

function settingsView() {
  return `
    ${pageHeader("الإعدادات", "إدارة المنشأة والمستخدمين والصلاحيات", "")}
    <div class="flow-grid">
      <article class="flow-card">${icon("box")}<h3>المواقع والفروع</h3><p>تكوين المستودعات والمناطق والأرفف.</p></article>
      <article class="flow-card">${icon("user")}<h3>المستخدمون والأدوار</h3><p>إدارة الحسابات ونطاقات الوصول والصلاحيات.</p></article>
      <article class="flow-card">${icon("alert")}<h3>قواعد المخزون</h3><p>حدود إعادة الطلب، FEFO، وأسباب التعديلات.</p></article>
    </div>
    <section class="panel table-panel" style="margin-top:14px">
      <div class="panel-header"><h2>مستويات إعادة الطلب</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>الصنف</th><th>المتاح</th><th>الحد الأدنى</th><th>إعادة الطلب</th><th>الحد الأعلى</th><th>الرف المفضل</th><th></th></tr></thead>
          <tbody>
            ${state.inventoryLevels.map(level => `
              <tr>
                <td><strong>${level.name}</strong><span style="display:block;color:var(--muted);direction:ltr">${level.code}</span></td>
                <td>${Number(level.available_quantity).toLocaleString("ar-SA")}</td>
                <td>${Number(level.min_quantity).toLocaleString("ar-SA")}</td>
                <td>${Number(level.reorder_quantity).toLocaleString("ar-SA")}</td>
                <td>${Number(level.max_quantity).toLocaleString("ar-SA")}</td>
                <td>${level.preferred_bin || "-"}</td>
                <td><button class="button" data-edit-level="${level.code}">تعديل</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderView(view) {
  state.view = view;
  const content = document.querySelector("#content");
  const views = {
    dashboard: dashboardView,
    inventory: inventoryView,
    receiving: () => listView("receiving"),
    shipments: () => listView("shipments"),
    reports: reportsView,
    settings: settingsView
  };
  content.innerHTML = (views[view] || dashboardView)();
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === view));
  if (view === "inventory") {
    renderInventoryRows();
    document.querySelector("#inventorySearch").addEventListener("input", event => {
      renderInventoryRows(event.target.value, document.querySelector("#categoryFilter").value);
    });
    document.querySelector("#categoryFilter").addEventListener("change", event => {
      renderInventoryRows(document.querySelector("#inventorySearch").value, event.target.value);
    });
  }
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function openAdjustment(code) {
  const item = state.inventory.find(row => row.code === code);
  if (!item) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <form class="modal" id="adjustForm">
      <div class="panel-header"><h2>تعديل مخزون: ${item.name}</h2><button type="button" class="text-button" data-close-modal>إغلاق</button></div>
      <div class="modal-body">
        <label>الكمية الجديدة<input name="quantity" type="number" min="0" step="1" value="${item.quantity}" required /></label>
        <label>سبب التعديل<select name="reason" required><option value="physical_count">جرد فعلي</option><option value="damaged">تالف</option><option value="missing">مفقود</option><option value="correction">تصحيح إدخال</option></select></label>
        <label>ملاحظة<input name="comment" type="text" placeholder="اختياري" /></label>
      </div>
      <div class="modal-actions"><button type="button" class="button" data-close-modal>إلغاء</button><button type="submit" class="button primary">حفظ التعديل</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.hasAttribute("data-close-modal")) overlay.remove();
  });
  overlay.querySelector("#adjustForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const quantity = Number(data.get("quantity"));
    try {
      const response = await authFetch(`/api/v1/products/${encodeURIComponent(item.code)}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity,
          reason_code: String(data.get("reason")),
          comment: String(data.get("comment") || ""),
          idempotency_key: `${item.code}-${Date.now()}`
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر حفظ التعديل");
      }
      item.quantity = quantity;
      overlay.remove();
      renderInventoryRows(document.querySelector("#inventorySearch")?.value || "", document.querySelector("#categoryFilter")?.value || "");
      showToast(`تم حفظ تعديل ${item.name}`);
    } catch (error) {
      showToast(error.message);
    }
  });
}

function openProductModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <form class="modal" id="productForm">
      <div class="panel-header"><h2>إضافة صنف جديد</h2><button type="button" class="text-button" data-close-modal>إغلاق</button></div>
      <div class="modal-body">
        <label>اسم الصنف<input name="name" type="text" required placeholder="مثال: قفازات لاتكس" /></label>
        <label>رمز الصنف<input name="code" type="text" required placeholder="MED-0000" /></label>
        <label>التصنيف<select name="category" required><option>مستلزمات الوقاية</option><option>العناية بالجروح</option><option>المواد الطبية</option><option>سوائل وريدية</option></select></label>
        <label>الكمية الافتتاحية<input name="quantity" type="number" min="0" step="1" value="0" required /></label>
        <label>رقم الدفعة<input name="lot" type="text" required placeholder="LT-00000" /></label>
        <label>تاريخ الانتهاء<input name="expiry" type="date" required /></label>
      </div>
      <div class="modal-actions"><button type="button" class="button" data-close-modal>إلغاء</button><button type="submit" class="button primary">إضافة الصنف</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.hasAttribute("data-close-modal")) overlay.remove();
  });
  overlay.querySelector("#productForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = String(data.get("code")).trim().toUpperCase();
    if (state.inventory.some(item => item.code === code)) {
      showToast("رمز الصنف مستخدم بالفعل");
      return;
    }
    try {
      const response = await authFetch("/api/v1/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name: String(data.get("name")).trim(),
          category: String(data.get("category")),
          quantity: Number(data.get("quantity")),
          lot: String(data.get("lot")).trim().toUpperCase(),
          expiry: String(data.get("expiry")),
          unit: "علبة"
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر إضافة الصنف");
      }
      const added = await response.json();
      state.inventory.unshift(added);
      overlay.remove();
      renderInventoryRows();
      showToast("تمت إضافة الصنف إلى المخزون");
    } catch (error) {
      showToast(error.message);
    }
  });
}

function openInventoryLevelModal(code) {
  const level = state.inventoryLevels.find(row => row.code === code);
  if (!level) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <form class="modal" id="inventoryLevelForm">
      <div class="panel-header"><h2>مستوى المخزون: ${level.name}</h2><button type="button" class="text-button" data-close-modal>إغلاق</button></div>
      <div class="modal-body">
        <label>الحد الأدنى<input name="min_quantity" type="number" min="0" step="0.001" value="${level.min_quantity}" required /></label>
        <label>كمية إعادة الطلب<input name="reorder_quantity" type="number" min="0" step="0.001" value="${level.reorder_quantity}" required /></label>
        <label>الحد الأعلى<input name="max_quantity" type="number" min="0" step="0.001" value="${level.max_quantity}" required /></label>
        <label>الرف المفضل<input name="preferred_bin" type="text" value="${level.preferred_bin || ""}" /></label>
        <label>موقع التجديد<input name="replenishment_bin" type="text" value="${level.replenishment_bin || ""}" /></label>
        <label>مدة التوريد بالأيام<input name="expected_lead_time_days" type="number" min="0" step="1" value="${level.expected_lead_time_days || 0}" /></label>
        <label>فترة التجديد بالأيام<input name="replenishment_period_days" type="number" min="0" step="1" value="${level.replenishment_period_days || 30}" /></label>
      </div>
      <div class="modal-actions"><button type="button" class="button" data-close-modal>إلغاء</button><button type="submit" class="button primary">حفظ المستويات</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.hasAttribute("data-close-modal")) overlay.remove();
  });
  overlay.querySelector("#inventoryLevelForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const response = await authFetch(`/api/v1/inventory-levels/${encodeURIComponent(code)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          min_quantity: Number(data.get("min_quantity")),
          reorder_quantity: Number(data.get("reorder_quantity")),
          max_quantity: Number(data.get("max_quantity")),
          preferred_bin: String(data.get("preferred_bin")),
          replenishment_bin: String(data.get("replenishment_bin")),
          expected_lead_time_days: Number(data.get("expected_lead_time_days")),
          replenishment_period_days: Number(data.get("replenishment_period_days"))
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر حفظ مستويات المخزون");
      }
      await loadInventory();
      overlay.remove();
      renderView("settings");
      showToast(`تم حفظ مستوى مخزون ${level.name}`);
    } catch (error) {
      showToast(error.message);
    }
  });
}

function openReceivingModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <form class="modal" id="receivingForm">
      <div class="panel-header"><h2>استلام وارد جديد</h2><button type="button" class="text-button" data-close-modal>إغلاق</button></div>
      <div class="modal-body">
        <label>المورد<input name="supplier" type="text" required placeholder="اسم المورد" /></label>
        <label>الصنف<select name="product_code" required>
          ${state.inventory.map(item => `<option value="${item.code}">${item.name} — ${item.code}</option>`).join("")}
        </select></label>
        <label>رقم الدفعة<input name="lot" type="text" required placeholder="LT-25001" /></label>
        <label>تاريخ الانتهاء<input name="expiry" type="date" required /></label>
        <label>الكمية المستلمة<input name="quantity" type="number" min="0.001" step="0.001" required /></label>
      </div>
      <div class="modal-actions"><button type="button" class="button" data-close-modal>إلغاء</button><button type="submit" class="button primary">إنشاء الاستلام</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.hasAttribute("data-close-modal")) overlay.remove();
  });
  overlay.querySelector("#receivingForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const response = await authFetch("/api/v1/receiving", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier: String(data.get("supplier")).trim(),
          lines: [{
            product_code: String(data.get("product_code")),
            lot: String(data.get("lot")).trim().toUpperCase(),
            expiry: String(data.get("expiry")),
            quantity: Number(data.get("quantity"))
          }]
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر إنشاء الاستلام");
      }
      const receiving = await response.json();
      state.receiving.unshift(receiving);
      overlay.remove();
      if (state.view === "receiving") renderView("receiving");
      showToast(`تم إنشاء الاستلام ${receiving.id}`);
    } catch (error) {
      showToast(error.message);
    }
  });
}

async function completeReceiving(reference) {
  try {
    const response = await authFetch(`/api/v1/receiving/${encodeURIComponent(reference)}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "تعذر إيداع الاستلام");
    }
    const completed = await response.json();
    const index = state.receiving.findIndex(item => item.id === reference);
    if (index >= 0) {
      state.receiving[index] = {
        ...state.receiving[index],
        status: "complete",
        status_label: "مكتمل"
      };
    }
    await loadInventory();
    renderView("receiving");
    showToast(`تم إيداع الاستلام ${completed.id}`);
  } catch (error) {
    showToast(error.message);
  }
}

function openShipmentModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <form class="modal" id="shipmentForm">
      <div class="panel-header"><h2>شحنة جديدة</h2><button type="button" class="text-button" data-close-modal>إغلاق</button></div>
      <div class="modal-body">
        <label>الوجهة<input name="destination" type="text" required placeholder="المستودع أو المنشأة المستلمة" /></label>
        <label>الصنف<select name="product_code" required>
          ${state.inventory.map(item => `<option value="${item.code}">${item.name} — ${item.code}</option>`).join("")}
        </select></label>
        <label>الكمية المطلوبة<input name="quantity" type="number" min="0.001" step="0.001" required /></label>
      </div>
      <div class="modal-actions"><button type="button" class="button" data-close-modal>إلغاء</button><button type="submit" class="button primary">إنشاء الشحنة</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.hasAttribute("data-close-modal")) overlay.remove();
  });
  overlay.querySelector("#shipmentForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const response = await authFetch("/api/v1/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: String(data.get("destination")).trim(),
          lines: [{
            product_code: String(data.get("product_code")),
            quantity: Number(data.get("quantity"))
          }]
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر إنشاء الشحنة");
      }
      const shipment = await response.json();
      state.shipments.unshift(shipment);
      overlay.remove();
      if (state.view === "shipments") renderView("shipments");
      showToast(`تم إنشاء الشحنة ${shipment.id}`);
    } catch (error) {
      showToast(error.message);
    }
  });
}

async function shipShipment(reference) {
  try {
    const response = await authFetch(`/api/v1/shipments/${encodeURIComponent(reference)}/ship`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "تعذر شحن الشحنة");
    }
    const shipped = await response.json();
    await loadInventory();
    renderView("shipments");
    showToast(`تم شحن الشحنة ${shipped.id}`);
  } catch (error) {
    showToast(error.message);
  }
}

document.querySelectorAll(".nav-item[data-view]").forEach(button => {
  button.addEventListener("click", () => {
    renderView(button.dataset.view);
    document.querySelector("#sidebar").classList.remove("open");
  });
});

document.querySelector("#menuButton").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.toggle("open");
});

document.querySelector("#content").addEventListener("click", event => {
  const viewLink = event.target.closest("[data-view-link]");
  if (viewLink) renderView(viewLink.dataset.viewLink);

  const adjust = event.target.closest("[data-adjust]");
  if (adjust) openAdjustment(adjust.dataset.adjust);

  const editLevel = event.target.closest("[data-edit-level]");
  if (editLevel) openInventoryLevelModal(editLevel.dataset.editLevel);

  const completeReceivingButton = event.target.closest("[data-complete-receiving]");
  if (completeReceivingButton) {
    completeReceiving(completeReceivingButton.dataset.completeReceiving);
  }

  const shipButton = event.target.closest("[data-ship]");
  if (shipButton) {
    shipShipment(shipButton.dataset.ship);
  }

  const action = event.target.closest("[data-action]");
  if (!action) return;
  if (action.dataset.action === "export") showToast("تم تجهيز تقرير CSV للتنزيل");
  if (action.dataset.action === "receive") openReceivingModal();
  if (action.dataset.action === "shipment") openShipmentModal();
  if (action.dataset.action === "add-product") openProductModal();
});

document.querySelector("#globalSearch").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    renderView("inventory");
    const input = document.querySelector("#inventorySearch");
    input.value = event.currentTarget.value;
    renderInventoryRows(input.value);
  }
});

document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#globalSearch").focus();
  }
});

async function boot() {
  if (!state.token) {
    openLoginModal();
    return;
  }
  const response = await authFetch("/api/v1/auth/me");
  if (!response.ok) {
    openLoginModal();
    return;
  }
  const result = await response.json();
  state.user = result.user;
  localStorage.setItem("makhzan-user", JSON.stringify(state.user));
  const profileName = document.querySelector(".profile strong");
  const profileRole = document.querySelector(".profile span");
  if (profileName) profileName.textContent = state.user.display_name;
  if (profileRole) {
    profileRole.textContent =
      state.user.role_name === "admin" ? "مدير النظام"
      : state.user.role_name === "warehouse" ? "موظف المستودع"
      : "مراجع مخزون";
  }
  await loadInventory();
}

function openLoginModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay login-overlay";
  overlay.innerHTML = `
    <form class="modal login-modal" id="loginForm">
      <div class="login-brand">
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32"><path d="M5 10.5 16 5l11 5.5v11L16 27 5 21.5v-11Z"/><path d="M5 10.5 16 16l11-5.5M16 16v11"/></svg>
        </div>
        <strong>تسجيل الدخول إلى مخزن</strong>
      </div>
      <div class="modal-body">
        <label>اسم المستخدم<input name="username" type="text" autocomplete="username" value="admin" required /></label>
        <label>كلمة المرور<input name="password" type="password" autocomplete="current-password" value="admin123" required /></label>
      </div>
      <div class="modal-actions"><button type="submit" class="button primary">دخول</button></div>
    </form>
  `;
  document.body.append(overlay);
  overlay.querySelector("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: String(data.get("username")).trim(),
          password: String(data.get("password"))
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "تعذر تسجيل الدخول");
      }
      const result = await response.json();
      state.token = result.token;
      state.user = result.user;
      localStorage.setItem("makhzan-token", state.token);
      localStorage.setItem("makhzan-user", JSON.stringify(state.user));
      overlay.remove();
      await loadInventory();
      showToast(`مرحبًا ${state.user.display_name}`);
    } catch (error) {
      showToast(error.message);
    }
  });
}

document.querySelector(".profile .icon-button").addEventListener("click", async () => {
  if (!state.token) return;
  await authFetch("/api/v1/auth/logout", { method: "POST" });
  state.token = "";
  state.user = null;
  localStorage.removeItem("makhzan-token");
  localStorage.removeItem("makhzan-user");
  openLoginModal();
});

boot();
