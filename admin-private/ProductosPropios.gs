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
  return count > 0 ? sheet.getRange(2, 1, count, GC_OWN_HEADERS.length).getValues() : [];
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
      id: String(row[0]), name: String(row[2]), source: 'own', sourceLabel: 'Propio', category: String(row[3]),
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
    const sheet = gcOwnSheet_(ctx.ss, false);
    const rows = gcOwnRows_(sheet);
    const index = rows.findIndex(row => String(row[0]) === String(payload.id));
    if (index < 0) throw new Error('No se encontró el producto propio.');
    const row = rows[index];
    sheet.getRange(index + 2, 3, 1, 9).setValues([[
      name, gcOwnLiteral_(row[3], 120), gcOwnLiteral_(row[4], 1000), photo, price, promo, stock,
      !payload.soldOut, payload.shipping
    ]]);
    SpreadsheetApp.flush();
    return {ok: true};
  } finally {
    lock.releaseLock();
  }
}
