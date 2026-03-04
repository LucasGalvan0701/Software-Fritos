// --- Supabase Config ---
const SUPABASE_URL = 'https://aiyhwnmptmpwxqzofzpk.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpeWh3bm1wdG1wd3hxem9menBrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2NDIyMTgsImV4cCI6MjA4ODIxODIxOH0.yJP-psZS26j9wg_Fr_k853BT4XO6bHJrFY_JStGrnlU';

// Important: Use a different name for the client instance than the library global 'supabase'
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// --- State Management ---
let store = {
    products: [],
    pendingOrders: [],
    completedSales: [],
    expenses: [],
    currentOrder: []
};

// --- Utils ---
const formatCurrency = (val) => {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0
    }).format(val);
};

// --- Supabase Syncing ---
async function syncFromDB() {
    const { data: prods } = await db.from('products').select('*').order('name', { ascending: true });
    store.products = prods || [];

    const { data: pends } = await db.from('orders').select('*').is('paid_at', null).order('created_at', { ascending: true });
    store.pendingOrders = pends || [];

    const { data: exps } = await db.from('expenses').select('*').order('created_at', { ascending: true });
    store.expenses = exps || [];

    const { data: sales } = await db.from('orders').select('*').not('paid_at', 'is', null).order('paid_at', { ascending: false });
    store.completedSales = sales || [];

    renderCurrentView();
}

let activeView = 'pos';
function renderCurrentView() {
    if (activeView === 'pos') renderPOS();
    if (activeView === 'inventory') renderInventory();
    if (activeView === 'finance') renderFinance();
}

// --- Navigation ---
function showView(viewId) {
    activeView = viewId;
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.querySelectorAll('.main-nav button').forEach(b => b.classList.remove('active'));

    const section = document.getElementById(`view-${viewId}`);
    const navBtn = document.getElementById(`nav-${viewId}`);

    if (section) section.classList.remove('hidden');
    if (navBtn) navBtn.classList.add('active');

    syncFromDB();
}

// --- POS Logic ---
function renderPOS() {
    const grid = document.getElementById('pos-grid');
    grid.innerHTML = '';
    const activeProducts = store.products.filter(p => p.active);

    activeProducts.forEach(product => {
        const btn = document.createElement('div');
        btn.className = 'product-btn';
        btn.innerHTML = `
            <span class="name">${product.name}</span>
            <span class="price">${formatCurrency(product.price)}</span>
        `;
        btn.onclick = () => addToOrderPrompt(product);
        grid.appendChild(btn);
    });
    updateOrderSummary();
    renderQuickCashier();
}

function renderQuickCashier() {
    const cashier = document.getElementById('quick-cashier');
    const list = document.getElementById('quick-pending-list');
    if (!cashier || !list) return;

    if (store.pendingOrders.length === 0) {
        cashier.classList.add('hidden');
        return;
    }

    cashier.classList.remove('hidden');
    list.innerHTML = store.pendingOrders.map((order, index) => `
        <div class="quick-chip" onclick="collectPaymentPrompt('${order.id}')">
            <span class="queue-pos">${index + 1}</span>
            ${order.customer_name}
        </div>
    `).join('');
}

function addToOrderPrompt(product) {
    openModal(`
        <h3>¿Cuántas ${product.name}?</h3>
        <div class="qty-selector">
            <button class="qty-btn" onclick="updateQty(-1)">-</button>
            <input type="number" id="modal-qty" value="1" inputmode="numeric" min="1">
            <button class="qty-btn" onclick="updateQty(1)">+</button>
        </div>
    `, () => {
        const quantity = parseInt(document.getElementById('modal-qty').value) || 1;
        const existing = store.currentOrder.find(item => item.id === product.id);
        if (existing) existing.qty += quantity;
        else store.currentOrder.push({ ...product, qty: quantity });
        updateOrderSummary();
        closeModal();
    });
    setTimeout(() => { document.getElementById('modal-qty').select(); }, 100);
    window.updateQty = (delta) => {
        const input = document.getElementById('modal-qty');
        input.value = Math.max(1, parseInt(input.value || 0) + delta);
    };
}

function updateOrderSummary() {
    const container = document.getElementById('pos-order-items');
    const count = store.currentOrder.reduce((sum, item) => sum + item.qty, 0);
    const total = store.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);

    document.getElementById('order-count').innerText = `${count} items`;
    document.getElementById('order-total').innerText = formatCurrency(total);

    if (container) {
        container.innerHTML = store.currentOrder.map(item => `
            <div class="mini-order-item">
                <span class="qty">${item.qty}</span>
                <span class="name">${item.name}</span>
                <button onclick="removeFromOrder('${item.id}')" class="remove">×</button>
            </div>
        `).join('');
    }
}

function removeFromOrder(id) {
    const idx = store.currentOrder.findIndex(i => i.id === id);
    if (idx !== -1) {
        store.currentOrder.splice(idx, 1);
    }
    updateOrderSummary();
}

function clearCurrentOrder() {
    store.currentOrder = [];
    updateOrderSummary();
}

async function openOrderModal() {
    if (store.currentOrder.length === 0) return alert('El pedido está vacío');
    openModal(`
        <h3 style="text-transform: uppercase; letter-spacing: 1px;">Guardar Pedido</h3>
        <div class="form-group">
            <label>Nombre del Cliente</label>
            <input type="text" id="order-name" placeholder="Ej: Mesa 1, Moto Azul..." autofocus>
        </div>
    `, async () => {
        const name = document.getElementById('order-name').value || 'Sin nombre';
        const total = store.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
        await db.from('orders').insert({ customer_name: name, items: store.currentOrder, total: total });
        store.currentOrder = [];
        closeModal();
        syncFromDB();
    });
}

async function payDirectly() {
    if (store.currentOrder.length === 0) return alert('No hay nada para cobrar');
    if (!confirm('¿Realizar cobro directo ahora?')) return;
    const total = store.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const summaryStr = store.currentOrder.map(i => `${i.qty}x ${i.name}`).join(', ');
    const { error } = await db.from('orders').insert({
        customer_name: `Directo: ${summaryStr}`,
        items: store.currentOrder,
        total: total,
        paid_at: new Date().toISOString()
    });
    if (error) return alert("Error");
    store.currentOrder = [];
    updateOrderSummary();
    syncFromDB();
}

async function collectPaymentPrompt(orderId) {
    const order = store.pendingOrders.find(o => o.id === orderId);
    if (!order) return;

    openModal(`
        <h4 style="margin:0; opacity:0.6; font-size:12px; text-transform:uppercase;">Cobrar Pedido</h4>
        <h2 style="margin:10px 0; font-size:28px;">${order.customer_name}</h2>
        <div style="background:#f9f9f9; padding:15px; border-radius:12px; margin-bottom:20px;">
            ${order.items.map(i => `<div style="display:flex; justify-content:space-between; margin-bottom:5px;"><span>${i.qty}x ${i.name}</span> <strong>${formatCurrency(i.price * i.qty)}</strong></div>`).join('')}
            <div style="border-top:2px solid #ddd; margin-top:10px; padding-top:10px; display:flex; justify-content:space-between; font-weight:900; font-size:18px;">
                <span>TOTAL</span>
                <span>${formatCurrency(order.total)}</span>
            </div>
        </div>
        <div style="margin-top: 10px;">
            <button class="btn-secondary" style="background:#000; color:white; width:100%; height:45px; border-radius:12px; font-weight:900; font-size:12px; text-transform:uppercase;" onclick="cancelOrder('${order.id}')">Eliminar Pedido (Se Arrepintió)</button>
        </div>
    `, async () => {
        await db.from('orders').update({ paid_at: new Date().toISOString() }).eq('id', orderId);
        closeModal();
        syncFromDB();
    });
    document.getElementById('modal-ok-btn').innerText = 'CONFIRMAR PAGO';
}

async function cancelOrder(orderId) {
    if (!confirm('¿Seguro que deseas eliminar este pedido pendiente?')) return;
    const { error } = await db.from('orders').delete().eq('id', orderId);
    if (error) return alert("Error al eliminar");
    closeModal();
    syncFromDB();
}

// --- Inventory Logic ---
function renderInventory() {
    const list = document.getElementById('inventory-list');
    list.innerHTML = '';
    store.products.forEach(p => {
        const div = document.createElement('div');
        div.className = 'list-item';
        div.innerHTML = `
            <div><strong>${p.name}</strong><br><span>${formatCurrency(p.price)}</span></div>
            <div>
                <button class="btn-small edit-btn" onclick="editProductPrompt('${p.id}')">✎</button>
                <button class="btn-small ${p.active ? '' : 'btn-secondary'}" onclick="toggleActive('${p.id}', ${p.active})">${p.active ? 'Activo' : 'Inactivo'}</button>
            </div>
        `;
        list.appendChild(div);
    });
}

async function toggleActive(id, currentStatus) {
    await db.from('products').update({ active: !currentStatus }).eq('id', id);
    syncFromDB();
}

function editProductPrompt(id) {
    const p = store.products.find(item => item.id === id);
    openModal(`
        <h3 style="text-transform: uppercase; letter-spacing: 1px;">Editar Producto</h3>
        <div class="form-group"><label>Nombre del frito</label><input type="text" id="edit-p-name" value="${p.name}"></div>
        <div class="form-group"><label>Precio ($)</label><input type="number" id="edit-p-price" value="${p.price}" inputmode="numeric"></div>
        <div style="margin-top: 10px;"><button class="btn-secondary delete-btn" style="background:#000; color:white; width:100%; height:50px; border-radius:12px; font-weight:900;" onclick="deleteProduct('${p.id}')">ELIMINAR PERMANENTE</button></div>
    `, async () => {
        const name = document.getElementById('edit-p-name').value;
        const price = parseInt(document.getElementById('edit-p-price').value);
        await db.from('products').update({ name, price }).eq('id', id);
        syncFromDB();
        closeModal();
    });
}

async function deleteProduct(id) {
    if (!confirm('¿Seguro?')) return;
    await db.from('products').delete().eq('id', id);
    syncFromDB();
    closeModal();
}

function openProductModal() {
    openModal(`
        <h3>Nuevo Producto</h3>
        <div class="form-group"><label>Nombre</label><input type="text" id="p-name"></div>
        <div class="form-group"><label>Precio</label><input type="number" id="p-price"></div>
    `, async () => {
        const name = document.getElementById('p-name').value;
        const price = parseInt(document.getElementById('p-price').value);
        if (!name || !price) return;
        await db.from('products').insert({ name, price });
        syncFromDB();
        closeModal();
    });
}

// --- Finance Logic (Expert Redesign) ---
function renderFinance() {
    const todayStr = new Date().toISOString().split('T')[0];

    // BLOCK 1: Inversión (Compras)
    const todayExpenses = store.expenses.filter(e => e.created_at.startsWith(todayStr));
    const totalExp = todayExpenses.reduce((sum, e) => sum + e.amount, 0);

    document.getElementById('today-expenses-total').innerText = formatCurrency(totalExp);

    const expensesSummary = document.getElementById('today-expenses-summary');
    expensesSummary.innerHTML = `
        <div style="display: flex; align-items: center; gap: 5px; color: #f44336; font-weight: 700; margin-top: 5px;">
            <span>📋</span> ${todayExpenses.length} compras hoy
        </div>
    `;

    // BLOCK 2: Ventas
    const todaySales = store.completedSales.filter(s => s.paid_at.startsWith(todayStr));
    const totalSales = todaySales.reduce((sum, s) => sum + s.total, 0);

    document.getElementById('today-sales-total').innerText = formatCurrency(totalSales);
    document.getElementById('today-sales-count').innerText = `${todaySales.length} pedidos hoy`;

    // BLOCK 3: Ganancias (Semanal)
    const currentWeekKey = getWeekDescriptor(new Date());
    const weekSalesArr = store.completedSales.filter(s => getWeekDescriptor(new Date(s.paid_at)) === currentWeekKey);
    const weekExpsArr = store.expenses.filter(e => getWeekDescriptor(new Date(e.created_at)) === currentWeekKey);

    const weekSalesTotal = weekSalesArr.reduce((sum, s) => sum + s.total, 0);
    const weekExpsTotal = weekExpsArr.reduce((sum, e) => sum + e.amount, 0);
    const weekProfit = weekSalesTotal - weekExpsTotal;

    document.getElementById('weekly-profit-total').innerText = formatCurrency(weekProfit);
    document.getElementById('weekly-range-text').innerText = currentWeekKey;

    window.currentTodaySales = todaySales;
    window.currentTodayExpenses = todayExpenses;
    window.currentWeekSales = weekSalesArr;
    window.currentWeekExpenses = weekExpsArr;

    // BLOCK 4: Historial
    renderDrillDownHistory();
}

function openWeeklyDetail() {
    const currentWeekKey = getWeekDescriptor(new Date());
    const sales = window.currentWeekSales || [];
    const expenses = window.currentWeekExpenses || [];

    // Agrupar por día
    const days = {};
    sales.forEach(s => {
        const d = s.paid_at.split('T')[0];
        if (!days[d]) days[d] = { sales: 0, expenses: 0 };
        days[d].sales += s.total;
    });
    expenses.forEach(e => {
        const d = e.created_at.split('T')[0];
        if (!days[d]) days[d] = { sales: 0, expenses: 0 };
        days[d].expenses += e.amount;
    });

    const sortedDays = Object.keys(days).sort((a, b) => b.localeCompare(a));

    const html = `
        <h3 style="margin-bottom: 5px; font-size: 24px; color: #000; font-weight: 900;">Ganancias Semanales</h3>
        <p style="color: #666; margin-bottom: 25px; font-weight: 600;">${currentWeekKey}</p>
        
        <div style="max-height: 500px; overflow-y: auto;">
            ${sortedDays.map(dKey => {
        const data = days[dKey];
        const net = data.sales - data.expenses;
        const dObj = new Date(dKey + 'T12:00:00');
        return `
                    <div style="background: #fff; border: 2px solid #000; padding: 18px; border-radius: 20px; margin-bottom: 12px; box-shadow: 4px 4px 0px #eee;">
                        <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding-bottom: 10px; margin-bottom: 10px;">
                            <strong style="text-transform: capitalize; font-size: 16px;">${formatNiceDate(dObj)}</strong>
                            <strong style="color: ${net >= 0 ? 'var(--success)' : '#f44336'}; font-size: 18px;">${formatCurrency(net)}</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 13px;">
                            <span style="color: #666; font-weight:600;">Ventas: <span style="color: var(--success);">${formatCurrency(data.sales)}</span></span>
                            <span style="color: #666; font-weight:600;">Gastos: <span style="color: #f44336;">-${formatCurrency(data.expenses)}</span></span>
                        </div>
                    </div>
                `;
    }).join('') || '<p style="text-align:center; padding: 40px;">Sin registros esta semana</p>'}
        </div>
    `;

    openModal(html, () => closeModal());
    document.getElementById('modal-ok-btn').innerText = 'Cerrar';
}

function showOnlyProductTable() {
    const sales = window.currentTodaySales || [];
    const consolidated = {};
    sales.forEach(order => {
        order.items.forEach(item => {
            if (!consolidated[item.name]) {
                consolidated[item.name] = { qty: 0 };
            }
            consolidated[item.name].qty += item.qty;
        });
    });

    const productsHtml = Object.keys(consolidated).length > 0 ? `
        <table style="width: 100%; border-collapse: collapse; border: 2px solid #000; background: #fff; border-radius: 12px; overflow: hidden;">
            <thead style="background: #000; color: #fff;">
                <tr>
                    <th style="padding: 12px; text-align: left; font-size: 13px; text-transform: uppercase;">Producto</th>
                    <th style="padding: 12px; text-align: center; font-size: 13px; text-transform: uppercase;">Cant.</th>
                </tr>
            </thead>
            <tbody>
                ${Object.keys(consolidated).sort().map((name, index) => {
        const p = consolidated[name];
        return `
                        <tr style="border-bottom: 2px solid #eee; background: ${index % 2 === 0 ? '#fff' : '#fcfcfc'};">
                            <td style="padding: 14px 12px; font-weight: 700; color: #000; font-size: 15px;">${name}</td>
                            <td style="padding: 14px 12px; text-align: center; font-weight: 900; color: var(--primary); font-size: 16px;">${p.qty}</td>
                        </tr>
                    `;
    }).join('')}
            </tbody>
        </table>
    ` : '<p style="text-align:center; padding: 40px; border: 2px dashed #ddd; border-radius: 20px;">No hubo ventas hoy</p>';

    openModal(`
        <h3 style="margin-bottom: 20px; font-size: 22px; color: #000; font-weight: 900; text-transform: uppercase;">Fritos de Hoy</h3>
        ${productsHtml}
    `, () => closeModal());
    document.getElementById('modal-ok-btn').innerText = 'Cerrar';
}

let drillState = { level: 'months', filter: null };

function renderDrillDownHistory() {
    const container = document.getElementById('history-container');
    if (!container) return;
    container.innerHTML = '';
    const todayStr = new Date().toISOString().split('T')[0];
    const pastSales = store.completedSales.filter(s => !s.paid_at.startsWith(todayStr));
    const pastExpenses = store.expenses.filter(e => !e.created_at.startsWith(todayStr));

    if (drillState.level === 'months') renderMonths(container, pastSales);
    else if (drillState.level === 'weeks') renderWeeks(container, pastSales, drillState.filter);
    else if (drillState.level === 'days') renderDays(container, pastSales, pastExpenses, drillState.filter);
}

function renderMonths(container, sales) {
    const monthGroups = {};
    sales.forEach(s => {
        const mKey = new Date(s.paid_at).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
        if (!monthGroups[mKey]) monthGroups[mKey] = 0;
        monthGroups[mKey] += s.total;
    });
    const sortedMonths = Object.keys(monthGroups).sort((a, b) => b.localeCompare(a));
    if (!sortedMonths.length) return container.innerHTML = '<p style="text-align:center; color:#999;">Vacío</p>';
    sortedMonths.forEach(mKey => {
        const div = document.createElement('div');
        div.className = 'drill-card';
        div.onclick = () => { drillState = { level: 'weeks', filter: mKey }; renderDrillDownHistory(); };
        div.innerHTML = `<span class="title" style="text-transform: capitalize;">${mKey}</span><div style="display:flex; align-items:center"><span class="total-amt">${formatCurrency(monthGroups[mKey])}</span><span class="icon-right" style="margin-left: 10px;">›</span></div>`;
        container.appendChild(div);
    });
}

function renderWeeks(container, sales, mFilter) {
    container.innerHTML = `<button class="btn-secondary" onclick="drillState={level:'months', filter:null}; renderDrillDownHistory();" style="margin-bottom: 15px; background: #eee; color: #555; height: 36px; padding: 0 15px; border:none; border-radius:10px;">← Meses</button>`;
    const weekGroups = {};
    sales.filter(s => new Date(s.paid_at).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) === mFilter)
        .forEach(s => {
            const wKey = getWeekDescriptor(new Date(s.paid_at));
            if (!weekGroups[wKey]) weekGroups[wKey] = 0;
            weekGroups[wKey] += s.total;
        });
    Object.keys(weekGroups).forEach(wKey => {
        const div = document.createElement('div');
        div.className = 'drill-card week';
        div.onclick = () => { drillState = { level: 'days', filter: { month: mFilter, week: wKey } }; renderDrillDownHistory(); };
        div.innerHTML = `<span class="title">${wKey}</span><div style="display:flex; align-items:center"><span class="total-amt">${formatCurrency(weekGroups[wKey])}</span><span class="icon-right" style="margin-left: 10px;">›</span></div>`;
        container.appendChild(div);
    });
}

function renderDays(container, sales, expenses, filter) {
    container.innerHTML = `<button class="btn-secondary" onclick="drillState={level:'weeks', filter:'${filter.month}'}; renderDrillDownHistory();" style="margin-bottom: 15px; background: #eee; color: #555; height: 36px; padding: 0 15px; border:none; border-radius:10px;">← Semanas</button>`;
    const dayGroups = {};
    sales.filter(s => {
        const m = new Date(s.paid_at).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
        const w = getWeekDescriptor(new Date(s.paid_at));
        return m === filter.month && w === filter.week;
    }).forEach(s => {
        const dKey = s.paid_at.split('T')[0];
        if (!dayGroups[dKey]) dayGroups[dKey] = { sales: [], total: 0, expenses: [] };
        dayGroups[dKey].sales.push(s);
        dayGroups[dKey].total += s.total;
    });
    expenses.forEach(e => {
        const dKey = e.created_at.split('T')[0];
        if (dayGroups[dKey]) dayGroups[dKey].expenses.push(e);
    });
    Object.keys(dayGroups).sort((a, b) => b.localeCompare(a)).forEach(dKey => {
        const g = dayGroups[dKey];
        const dateObj = new Date(dKey + 'T12:00:00');
        const dayExp = g.expenses.reduce((sum, e) => sum + e.amount, 0);
        const net = g.total - dayExp;
        const div = document.createElement('div');
        div.className = 'drill-card day';
        div.onclick = () => openDayDetail(dKey, g.sales, g.expenses);
        div.innerHTML = `
            <div class="day-info"><strong style="display: block">${formatNiceDate(dateObj)}</strong><span style="font-size: 13px; color: #666;">${g.sales.length} pedidos</span></div>
            <div class="net-info"><span class="net-val" style="color: ${net >= 0 ? 'var(--success)' : '#f44336'}">${formatCurrency(net)}</span><span class="orders-count">Neto</span></div>
        `;
        container.appendChild(div);
    });
}

function openTodaySalesDetail() {
    openDayDetail('Hoy', window.currentTodaySales || [], window.currentTodayExpenses || []);
}

function openDayDetail(dateStr, sales, dayExpenses = []) {
    const totalSales = sales.reduce((sum, s) => sum + s.total, 0);
    const totalExp = dayExpenses.reduce((sum, e) => sum + e.amount, 0);

    // 1. Consolidación de Productos
    const consolidated = {};
    sales.forEach(order => {
        order.items.forEach(item => {
            if (!consolidated[item.name]) {
                consolidated[item.name] = { qty: 0, subtotal: 0 };
            }
            consolidated[item.name].qty += item.qty;
            consolidated[item.name].subtotal += (item.price * item.qty);
        });
    });

    const productTableHtml = Object.keys(consolidated).length > 0 ? `
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #000; background: #fff; border-radius: 12px; overflow: hidden; margin-top: 10px;">
            <thead style="background: #000; color: #fff;">
                <tr>
                    <th style="padding: 12px; text-align: left; font-size: 13px; text-transform: uppercase;">Producto</th>
                    <th style="padding: 12px; text-align: center; font-size: 13px; text-transform: uppercase;">Cant.</th>
                    <th style="padding: 12px; text-align: right; font-size: 13px; text-transform: uppercase;">Monto</th>
                </tr>
            </thead>
            <tbody>
                ${Object.keys(consolidated).sort().map((name, index) => {
        const p = consolidated[name];
        return `
                        <tr style="border-bottom: 1px solid #ddd; background: ${index % 2 === 0 ? '#fff' : '#f9f9f9'};">
                            <td style="padding: 14px 12px; font-weight: 700; color: #000; font-size: 15px;">${name}</td>
                            <td style="padding: 14px 12px; text-align: center; font-weight: 900; color: var(--primary); font-size: 16px;">${p.qty}</td>
                            <td style="padding: 14px 12px; text-align: right; font-weight: 700; font-size: 15px;" class="money-text">${formatCurrency(p.subtotal)}</td>
                        </tr>
                    `;
    }).join('')}
            </tbody>
            <tfoot style="background: #eee;">
                <tr>
                    <td style="padding: 12px; font-weight: 900; color: #000;">TOTAL PRODUCTOS</td>
                    <td style="padding: 12px; text-align: center; font-weight: 900; background: var(--primary); color: white; display: table-cell;">${Object.values(consolidated).reduce((sum, p) => sum + p.qty, 0)}</td>
                    <td style="padding: 12px; text-align: right; font-weight: 900; font-size: 16px;">${formatCurrency(totalSales)}</td>
                </tr>
            </tfoot>
        </table>
    ` : '<p style="text-align:center; color:#999; padding: 40px; border: 2px dashed #ddd; border-radius: 20px;">No hubo ventas registradas</p>';

    const html = `
        <h3 style="margin-bottom: 5px; font-size: 24px; color: #000; font-weight: 900;">Balance de Vitrina</h3>
        <p style="color: #666; margin-bottom: 25px; font-weight: 600;">${dateStr}</p>
        
        <div style="background: var(--success); color: white; padding: 25px; border-radius: 20px; text-align: center; margin-bottom: 25px; box-shadow: 0 10px 20px rgba(0,0,0,0.1); border: 2px solid #000;">
            <span style="font-size: 14px; opacity: 1; text-transform: uppercase; font-weight: 900;">UTILIDAD NETA TOTAL</span><br>
            <strong style="font-size: 40px; letter-spacing: -1px;">${formatCurrency(totalSales - totalExp)}</strong>
        </div>

        <div style="display: flex; gap: 10px; margin-bottom: 25px;">
            <div style="flex: 1; background: #fff; padding: 15px; border-radius: 15px; text-align: center; border: 2px solid #000;">
                <span style="font-size: 10px; color: #000; text-transform: uppercase; font-weight: 900;">VENTAS (+)</span><br>
                <strong style="font-size: 20px; color: #000;">${formatCurrency(totalSales)}</strong>
            </div>
            <div style="flex: 1; background: #fff; padding: 15px; border-radius: 15px; text-align: center; border: 2px solid #000;">
                <span style="font-size: 10px; color: #000; text-transform: uppercase; font-weight: 900;">GASTOS (-)</span><br>
                <strong style="font-size: 20px; color: #f44336;">${formatCurrency(totalExp)}</strong>
            </div>
        </div>

        <h4 style="margin-bottom: 10px; font-size: 18px; color: #000; text-transform: uppercase; letter-spacing: 1px;">Resumen de Salida:</h4>
        <div style="max-height: 450px; overflow-y: auto; padding-bottom: 10px;">
            ${productTableHtml}

            ${dayExpenses.length ? `
                <div style="margin-top: 30px; border-top: 4px solid #000; padding-top: 20px;">
                    <h4 style="margin-bottom: 15px; color: #000; text-transform: uppercase; font-size: 16px;">Detalle de Compras/Insumos:</h4>
                    ${dayExpenses.map(e => `
                        <div style="display: flex; justify-content: space-between; align-items: center; border: 1px solid #ddd; padding: 15px; background: #fff !important; border-radius: 12px; margin-bottom: 8px; border-left: 10px solid #f44336;">
                            <strong style="color: #000; font-size: 16px;">${e.description}</strong>
                            <strong class="money-text" style="color: #f44336 !important; font-size: 18px;">-${formatCurrency(e.amount)}</strong>
                        </div>
                    `).join('')}
                </div>
            ` : ''}
        </div>
    `;
    openModal(html, () => closeModal());
    document.getElementById('modal-ok-btn').innerText = 'Cerrar';
}

function openExpenseModal() {
    openModal(`
        <h3 style="text-transform: uppercase; letter-spacing: 1px;">Registrar Compra</h3>
        <div class="form-group"><label>¿Qué compraste? (Insumo)</label><input type="text" id="e-desc" placeholder="Ej: Aceite, Papa, Carne..."></div>
        <div class="form-group"><label>¿Cuánto costó?</label><input type="number" id="e-amount" placeholder="Monto total ($)" inputmode="numeric"></div>
    `, async () => {
        const description = document.getElementById('e-desc').value;
        const amount = parseInt(document.getElementById('e-amount').value);
        if (!description || !amount) return;
        await db.from('expenses').insert({ description, amount: Math.round(amount), days: 1 });
        syncFromDB();
        closeModal();
    });
}

function getWeekDescriptor(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - (day === 0 ? 6 : day - 1);
    const mon = new Date(d.setDate(diff));
    const sun = new Date(new Date(mon).setDate(mon.getDate() + 6));
    const fmt = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
    return `Semana ${fmt(mon)} - ${fmt(sun)}`;
}

function formatNiceDate(d) {
    return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' });
}

function openModal(html, onOk) {
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('modal-ok-btn').onclick = onOk;
    document.getElementById('modal-ok-btn').innerText = 'Aceptar';
}

function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
}

function openTodayExpensesDetail() {
    const todayExpenses = window.currentTodayExpenses || [];
    const totalExp = todayExpenses.reduce((sum, e) => sum + e.amount, 0);

    const html = `
        <h3 style="margin-bottom: 5px; font-size: 24px; color: #000; font-weight: 900;">Detalle de Egresos</h3>
        <p style="color: #666; margin-bottom: 25px; font-weight: 600;">Hoy</p>
        
        <div style="background: #f44336; color: white; padding: 25px; border-radius: 20px; text-align: center; margin-bottom: 25px; box-shadow: 0 10px 20px rgba(244, 67, 54, 0.2); border: 2px solid #000;">
            <span style="font-size: 14px; opacity: 1; text-transform: uppercase; font-weight: 900;">Total Gastado Hoy</span><br>
            <strong style="font-size: 40px; letter-spacing: -1px;">${formatCurrency(totalExp)}</strong>
        </div>

        <h4 style="margin-bottom: 15px; font-size: 16px; color: #000; text-transform: uppercase;">Relación de Compras:</h4>
        <div style="max-height: 450px; overflow-y: auto;">
            ${todayExpenses.length ? todayExpenses.slice().reverse().map(e => `
                <div style="display: flex; justify-content: space-between; align-items: center; border: 2px solid #000; padding: 18px; background: #fff !important; border-radius: 16px; margin-bottom: 10px; box-shadow: 4px 4px 0px #eee;">
                    <div style="flex: 1;">
                        <strong style="color: #000; font-size: 16px; display: block;">${e.description}</strong>
                        <small style="color: #666; font-weight: 600;">💸 Gasto Directo</small>
                    </div>
                    <div style="text-align: right; display: flex; align-items: center; gap: 15px;">
                        <strong style="color: #f44336; font-size: 18px;">${formatCurrency(e.amount)}</strong>
                        <button onclick="deleteExpenseFromModal('${e.id}')" style="background: #000; color: #fff; border: none; border-radius: 8px; width: 32px; height: 32px; font-size: 20px; font-weight: 900; cursor: pointer;">×</button>
                    </div>
                </div>
            `).join('') : '<p style="text-align:center; padding: 40px; border: 2px dashed #ddd; border-radius: 20px;">No hay gastos hoy</p>'}
        </div>
    `;

    openModal(html, () => closeModal());
    document.getElementById('modal-ok-btn').innerText = 'Cerrar';
}

async function deleteExpenseFromModal(id) {
    if (!confirm("¿Deseas eliminar este gasto?")) return;
    await db.from('expenses').delete().eq('id', id);
    closeModal();
    syncFromDB();
}

async function deleteExpense(id) {
    if (!confirm("¿Deseas eliminar este gasto?")) return;
    await db.from('expenses').delete().eq('id', id);
    syncFromDB();
}

// Init
showView('pos');
