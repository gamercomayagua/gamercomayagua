const GC_OWN_TAB = 'Productos propios';
const GC_OWN_HEADERS = [
  'ID', 'Código', 'Nombre', 'Categoría', 'Descripción', 'Foto', 'Precio', 'Oferta',
  'Existencias', 'Activo', 'Envío gratis', 'Pago al recibir'
];
const GC_OWN_SITE = 'https://gamercomayagua.github.io/gamercomayagua/';
const GC_OWN_PREVIOUS_SITE = 'https://sdcomayagua.github.io/sdcomayagua/';

function gcOwnSheet_(ss, create) {
  const sheet = ss.getSheetByName(GC_OWN_TAB) || (create ? ss.insertSheet(GC_OWN_TAB) : null);
  if (!sheet) return null;
  const header = sheet.getRange(1, 1, 1, GC_OWN_HEADERS.length);
  if (create && sheet.getLastRow() === 0) {
    header.setValues([GC_OWN_HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const columns = header.getValues()[0];
    if (GC_OWN_HEADERS.some((name, index) => name !== columns[index])) {
      throw new Error('La pestaña Productos propios tiene encabezados diferentes.');
    }
  }
  return sheet;
}

function gcOwnImage_(value) {
  const image = String(value || '').trim();
  return /^https:\/\/[^\s]+$/i.test(image) ? image.slice(0, 1200) : '';
}

function gcOwnLiteral_(value, limit) {
  const text = String(value == null ? '' : value).trim().slice(0, limit);
  return /^[=']/.test(text) ? "'" + text : text;
}

function gcOwnRows_(sheet) {
  const count = sheet ? sheet.getLastRow() - 1 : 0;
  return count > 0 ? sheet.getRange(2, 1, count, 13).getValues() : [];
}

function gcOwnNormalize_(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function gcImportarProductosPropios() {
  const ctx = gcSheet_();
  const response = UrlFetchApp.fetch(GC_OWN_SITE + 'data/productos-propios.json', {muteHttpExceptions: true});
  if (response.getResponseCode() !== 200) throw new Error('No fue posible leer la lista pública de productos propios.');
  const {products, mirrors} = JSON.parse(response.getContentText());
  if (!Array.isArray(products) || !products.length || !mirrors) throw new Error('La lista de productos propios no tiene el formato esperado.');
  const supplierCount = ctx.tab.getLastRow() - 1;
  const supplier = supplierCount > 0 ? ctx.tab.getRange(2, 1, supplierCount, 6).getDisplayValues() : [];
  const key = (code, name) => gcOwnNormalize_(code) + '|' + gcOwnNormalize_(name);
  const supplierKeys = new Set(supplier.filter(row => row[5] && row[1]).map(row => key(row[5], row[1])));
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = gcOwnSheet_(ctx.ss, true);
    const ids = new Set(gcOwnRows_(sheet).map(row => String(row[0])));
    const added = [];
    for (const p of products) {
      if (!p || !/^[\w-]{1,43}$/.test(p.id) || !p.name || ids.has(p.id) ||
          (p.code && supplierKeys.has(key(p.code, p.name)))) continue;
      ids.add(p.id);
      const mirror = mirrors[p.id];
      const photo = mirror && mirror.source === p.image && /^assets\/[\w./-]+$/.test(mirror.path)
        ? GC_OWN_SITE + mirror.path
        : /^assets\/(?:catalog|products)\/[\w.-]+$/i.test(p.image) ? GC_OWN_PREVIOUS_SITE + p.image : gcOwnImage_(p.image);
      added.push([
        p.id, gcOwnLiteral_(p.code, 120), gcOwnLiteral_(p.name, 260), gcOwnLiteral_(p.category, 120),
        gcOwnLiteral_(p.description, 1000), photo, Number(p.price) || 0,
        Number(p.promoPrice) > 0 && Number(p.promoPrice) < Number(p.price) ? Number(p.promoPrice) : '',
        Number.isInteger(p.stock) && p.stock >= 0 ? p.stock : '', p.active === true,
        p.freeShipping === true, p.codAllowed === true
      ]);
    }
    if (added.length) {
      const start = sheet.getLastRow() + 1;
      sheet.getRange(start, 1, added.length, 2).setNumberFormat('@');
      sheet.getRange(start, 1, added.length, GC_OWN_HEADERS.length).setValues(added);
    }
    SpreadsheetApp.flush();
    return {added: added.length, existing: ids.size};
  } finally {
    lock.releaseLock();
  }
}

function gcBuscarProductosPropios(term, page) {
  const ctx = gcSheet_();
  const query = String(term || '').trim().slice(0, 120).split(/\s+/).map(gcOwnNormalize_).filter(Boolean);
  const rows = gcOwnRows_(gcOwnSheet_(ctx.ss, false)).filter(row => {
    const entry = gcOwnNormalize_(row.slice(0, 5).join(' '));
    return row[0] && row[2] && query.every(word => entry.includes(word));
  });
  const offset = Math.max(0, Math.floor(Number(page) || 0)) * GC_PRIVATE_PAGE_SIZE;
  return {
    items: rows.slice(offset, offset + GC_PRIVATE_PAGE_SIZE).map(row => ({
      id: String(row[0]), code:String(row[1]), gallery:String(row[12] || ''), name: String(row[2]), source: 'own', sourceLabel: 'Propio', category: String(row[3]),
      description: String(row[4]), photo: gcOwnImage_(row[5]), manual: row[6], normalPrice: Number(row[6]),
      price: Number(row[6]), promo: row[7], stock: row[8] === '' ? null : Number(row[8]),
      soldOut: row[9] !== true, shipping: row[10] === true
    })),
    total: rows.length,
    more: offset + GC_PRIVATE_PAGE_SIZE < rows.length
  };
}

function gcGuardarProductoPropio(payload) {
  const ctx = gcSheet_();
  const name = gcOwnLiteral_(payload.name, 260);
  const photo = gcOwnImage_(payload.photo);
  const price = Number(payload.manual);
  const promo = payload.promo === '' ? '' : Number(payload.promo);
  const stock = payload.stock === '' ? '' : Number(payload.stock);
  if (!name || !Number.isFinite(price) || price <= 0 || price > 1000000 ||
      (promo !== '' && (!Number.isFinite(promo) || promo <= 0 || promo >= price)) ||
      (stock !== '' && (!Number.isInteger(stock) || stock < 0 || stock > 1000000)) ||
      (payload.photo && !photo) || typeof payload.shipping !== 'boolean' || typeof payload.soldOut !== 'boolean') {
    throw new Error('Revisá el nombre, los precios, la foto y las existencias.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const creating = payload.creating === true;
    const sheet = gcOwnSheet_(ctx.ss, creating);
    const rows = gcOwnRows_(sheet);
    const index = rows.findIndex(row => String(row[0]) === String(payload.id));
    if (!creating && index < 0) throw new Error('No se encontró el producto propio.');
    const row = creating ? [] : rows[index];
    const id = creating ? 'gc-' + Utilities.getUuid() : String(row[0]);
    const code = String(payload.code ?? row[1] ?? '').trim().slice(0,120);
    if (code && code !== String(row[1] || '') && rows.some(r=>gcOwnNormalize_(r[1]) === gcOwnNormalize_(code)))
      throw new Error('Ya existe un producto propio con ese código.');
    const images = Array.isArray(payload.images) ? payload.images : null;
    if (images && (images.length > 7 || images.some(url=>!gcOwnImage_(url)) || (images[0] || '') !== photo))
      throw new Error('Revisá los enlaces de las fotos.');
    const target = creating ? sheet.getLastRow()+1 : index+2;
    const values = [gcOwnLiteral_(code,120),name,gcOwnLiteral_(payload.category ?? row[3],120),
      gcOwnLiteral_(payload.description ?? row[4],1000),photo,price,promo,stock,!payload.soldOut,payload.shipping];
    if (creating) {
      sheet.getRange(target,1,1,2).setNumberFormat('@');
      sheet.getRange(target,1,1,13).setValues([[id,...values,false,JSON.stringify(images || [])]]);
    } else {
      sheet.getRange(target,2,1,10).setValues([values]);
      if (images) sheet.getRange(target,13).setValue(JSON.stringify(images));
    }
    SpreadsheetApp.flush();
    return {ok:true,id:id};
  } finally {
    lock.releaseLock();
  }
}

/**
 * Aplica una acción a varios productos propios seleccionados en el panel privado.
 * Las llamadas siguen protegidas por gcSheet_(), que valida la identidad propietaria.
 */
function gcActualizarProductosPropiosMasivo(ids, action, value) {
  const ctx = gcSheet_();
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) {
    throw new Error('Seleccioná entre 1 y 200 productos propios.');
  }
  const selected = [...new Set(ids.map(id => String(id || '').trim()).filter(Boolean))];
  if (selected.length !== ids.length || selected.some(id => id.length > 100)) {
    throw new Error('La selección de productos no es válida.');
  }
  const allowedActions = ['price', 'percent', 'stock', 'soldOut', 'available', 'delete'];
  if (!allowedActions.includes(action)) throw new Error('La acción solicitada no es válida.');

  let amount = null;
  if (action === 'price') {
    amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw new Error('El precio debe ser mayor que cero y no superar L 1,000,000.');
    }
    amount = Math.ceil(amount);
  } else if (action === 'percent') {
    amount = Number(value);
    if (!Number.isFinite(amount) || amount < -99 || amount > 200) {
      throw new Error('El ajuste debe estar entre -99% y 200%.');
    }
  } else if (action === 'stock') {
    amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0 || amount > 1000000) {
      throw new Error('Las existencias deben ser un entero entre 0 y 1,000,000.');
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = gcOwnSheet_(ctx.ss, false);
    if (!sheet) throw new Error('No se encontró la hoja de productos propios.');
    const rows = gcOwnRows_(sheet);
    const rowById = new Map(rows.map((row, index) => [String(row[0]), index]));
    const missing = selected.filter(id => !rowById.has(id));
    if (missing.length) throw new Error('Uno o más productos ya no existen. Actualizá el catálogo e intentá de nuevo.');

    if (action === 'delete') {
      selected.map(id => rowById.get(id) + 2).sort((a, b) => b - a).forEach(rowNumber => sheet.deleteRow(rowNumber));
      SpreadsheetApp.flush();
      return {ok: true, deleted: selected.length};
    }

    selected.forEach(id => {
      const rowIndex = rowById.get(id);
      const rowNumber = rowIndex + 2;
      if (action === 'price' || action === 'percent') {
        const row = rows[rowIndex];
        const current = Number(row[6]);
        const base = action === 'price' ? amount : Math.ceil(current * (1 + amount / 100));
        if (!Number.isFinite(current) || current <= 0 || !Number.isFinite(base) || base <= 0 || base > 1000000) {
          throw new Error('No se pudo calcular un precio válido para «' + String(row[2] || id) + '».');
        }
        const promo = Number(row[7]);
        sheet.getRange(rowNumber, 7, 1, 2).setValues([[base, promo > 0 && promo < base ? promo : '']]);
      } else if (action === 'stock') {
        sheet.getRange(rowNumber, 9).setValue(amount);
      } else if (action === 'soldOut' || action === 'available') {
        sheet.getRange(rowNumber, 10).setValue(action === 'available');
      }
    });
    SpreadsheetApp.flush();
    return {ok: true, updated: selected.length, action: action};
  } finally {
    lock.releaseLock();
  }
}

// Una página de cada origen por consulta. Mantener sus identificadores separados.
function gcCatalogoMixto(term,page) {
  const own = gcBuscarProductosPropios(term,page);
  const supplier = gcSearchProducts(term,page);
  const items = [];
  for (let i=0; i<Math.max(own.items.length,supplier.items.length); i++) {
    if (own.items[i]) items.push(own.items[i]);
    if (supplier.items[i]) items.push(supplier.items[i]);
  }
  return {items:items,total:own.total+supplier.total,more:own.more || supplier.more,
    own:own.total,supplier:supplier.total};
}
