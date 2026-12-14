// Proyecto privado. Ver INSTALACION.md antes de cambiar el acceso.
const GC_PRIVATE_SHEET_ID = '1nz1_FtExSD9Z7wgZ9WKaz94_PCX1rX49bUGBuKIw8S8';
const GC_PRIVATE_OWNER = 'rguerrero9303922@educatrachos.hn';
const GC_PRIVATE_TAB = 'Catalogo';
const GC_PRIVATE_SETTINGS = 'Control Tienda';
const GC_PRIVATE_PAGE_SIZE = 35;

function gcRequireOwner_() {
  if (!gcAuthorized_()) throw new Error('Sesión vencida. Volvé a abrir el administrador.');
}

function gcSheet_() {
  gcRequireOwner_();
  const s = SpreadsheetApp.openById(GC_PRIVATE_SHEET_ID);
  const tab = s.getSheetByName(GC_PRIVATE_TAB);
  if (!tab) throw new Error('No existe la pestaña Catalogo');
  return { ss: s, tab: tab, settings: s.getSheetByName(GC_PRIVATE_SETTINGS) };
}

function gcGetSettings() {
  gcRequireOwner_();
  const ctx = gcSheet_();
  if (!ctx.settings) throw new Error('Falta la pestaña Control Tienda');
  const vals = ctx.settings.getRange('B2:B4').getValues().map(v => Number(v[0]) || 0);
  const markup = vals[0];
  const reduction = vals[1];
  const effective = vals[2] || (markup - reduction);
  return {
    markup: markup,
    reduction: reduction,
    effective: effective,
    count: Math.max(0, ctx.tab.getLastRow() - 1)
  };
}

function gcClean_(value) {
  return String(value == null ? '' : value).trim();
}

function gcSearchProducts(term, page) {
  gcRequireOwner_();
  const ctx = gcSheet_();
  const q = gcClean_(term).slice(0, 120);
  const pageNo = Math.max(0, Math.min(1000, Math.floor(Number(page) || 0)));
  const last = ctx.tab.getLastRow();
  const count = Math.max(0, last - 1);
  if (!count) return { items: [], total: 0, page: pageNo, more: false };
  const publicCols = ctx.tab.getRange(2, 1, count, 11).getValues();
  const privateCols = ctx.tab.getRange(2, 20, count, 6).getValues();
  function normalize(v) {
    return gcClean_(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function compact(v) {
    return normalize(v).replace(/\s+/g, '');
  }
  const normalized = normalize(q);
  const searchKey = compact(q);
  const words = normalized.split(' ').filter(Boolean);
  let found = 0;
  const items = [];
  for (let i = 0; i < count; i++) {
    const row = publicCols[i];
    const cfg = privateCols[i];
    const id = gcClean_(row[0]);
    const name = gcClean_(row[1]);
    if (!id || !name) continue;
    const text = [id, name, row[3], row[5], row[6], row[7], row[8]].join(' ');
    const normalizedText = normalize(text);
    const key = compact(text);
    const possible = words.every(word => normalizedText.includes(word) || key.includes(word));
    const alias = searchKey && (key.includes(searchKey) || key.includes(searchKey.replace(/ultra/g, 'u')) || key.includes(searchKey.replace(/s24u/g, 's24ultra')));
    if (q && !possible && !alias) continue;
    if (found >= pageNo * GC_PRIVATE_PAGE_SIZE && items.length < GC_PRIVATE_PAGE_SIZE) {
      items.push({
        id: id, source:'supplier', sourceLabel:'Proveedor', code:gcClean_(row[5]),
        description:gcClean_(row[8]),
        supplierId: gcPhoneDepotProductId_(id, row[9]),
        name: name,
        base: Number(row[2]) || 0,
        price: Number(cfg[1]) || 0,
        manual: cfg[0] === '' ? '' : Number(cfg[0]),
        shipping: gcClean_(cfg[2]).toUpperCase() === 'SI',
        soldOut: gcClean_(cfg[3]).toUpperCase() === 'AGOTADO',
        photo: /^https:\/\//.test(gcClean_(row[10])) ? gcClean_(row[10]) : '',
        category: gcClean_(row[6]),
        stock: cfg[4] === '' ? null : Number(cfg[4]),
        stockUpdated: cfg[5] instanceof Date ? Utilities.formatDate(cfg[5], Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') : ''
      });
    }
    found++;
  }
  return { items: items, total: found, page: pageNo, more: (pageNo + 1) * GC_PRIVATE_PAGE_SIZE < found };
}

function gcSaveProduct(payload) {
  gcRequireOwner_();
  if (!payload || typeof payload !== 'object') throw new Error('Datos inválidos.');
  const id = gcClean_(payload.id);
  if (!/^[a-zA-Z0-9_-]{1,65}$/.test(id)) throw new Error('ID inválido');
  const priceRaw = payload.manual;
  const manual = (priceRaw === '' || priceRaw === null || priceRaw === undefined) ? '' : Number(priceRaw);
  if (manual !== '' && (!Number.isFinite(manual) || manual <= 0 || manual > 1000000)) {
    throw new Error('El precio debe ser mayor que cero y menor que L 1,000,000.');
  }
  if (typeof payload.shipping !== 'boolean' || typeof payload.soldOut !== 'boolean') {
    throw new Error('Opciones inválidas');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ctx = gcSheet_();
    const finder = ctx.tab.getRange(2, 1, Math.max(1, ctx.tab.getLastRow() - 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (!finder) throw new Error('No se encontró el producto seleccionado');
    const row = finder.getRow();
    if (gcClean_(ctx.tab.getRange(row, 1).getDisplayValue()) !== id) {
      throw new Error('El producto cambió. Actualizá el buscador.');
    }
    const stock = payload.stock;
    if (stock != null && stock !== '' && (!Number.isInteger(Number(stock)) || Number(stock)<0 || Number(stock)>1000000))
      throw new Error('Revisá las existencias.');
    // No alterar fórmulas ni datos de origen al guardar solo precios.
    const changes = [];
    for (const [field, col, limit] of [['name',2,260],['category',7,120],['description',9,1000],['photo',11,900]]) {
      if (!Object.prototype.hasOwnProperty.call(payload,field)) continue;
      const cell = ctx.tab.getRange(row,col);
      const value = String(payload[field] || '').trim();
      if (value === gcClean_(cell.getValue())) continue;
      if (cell.getFormula() || value.length>limit || (field==='name' && !value) ||
          (field==='photo' && value && !gcOwnImage_(value))) throw new Error('Revisá los datos del proveedor o las fórmulas protegidas.');
      changes.push([cell,gcOwnLiteral_(value,limit)]);
    }
    changes.forEach(([cell,value])=>cell.setValue(value));
    ctx.tab.getRange(row, 20).setValue(manual);
    ctx.tab.getRange(row, 22, 1, 2).setValues([[payload.shipping ? 'SI' : 'NO', payload.soldOut ? 'AGOTADO' : 'DISPONIBLE']]);
    if (Object.prototype.hasOwnProperty.call(payload, 'stock') && String(ctx.tab.getRange(row,24).getValue()) !== String(stock)) {
      const raw = payload.stock;
      if (raw !== '' && raw != null && (!Number.isInteger(Number(raw)) || Number(raw) < 0 || Number(raw) > 1000000)) {
        throw new Error('Existencias: ingresa un entero de 0 a 1000000.');
      }
      ctx.tab.getRange(row, 24, 1, 2).setValues([[raw === '' || raw == null ? '' : Number(raw), raw === '' || raw == null ? '' : new Date()]]);
      if (raw !== '' && raw != null && Number(raw) < 4) {
        ctx.tab.getRange(row, 23).setValue('AGOTADO');
      }
    }
    SpreadsheetApp.flush();
    return { ok: true, id: id, price: ctx.tab.getRange(row, 21).getDisplayValue() };
  } finally {
    lock.releaseLock();
  }
}

function gcSaveMarkup(markup, reduction) {
  gcRequireOwner_();
  const n = Number(markup);
  const r = Number(reduction);
  if (!Number.isFinite(n) || !Number.isFinite(r) || n < 0 || n > 200 || r < 0 || r > n) {
    throw new Error('Revisa el aumento y la reducción (0 a 200%, reducción menor o igual al aumento).');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ctx = gcSheet_();
    if (!ctx.settings) throw new Error('Falta Control Tienda');
    ctx.settings.getRange('B2:B3').setValues([[n], [r]]);
    SpreadsheetApp.flush();
    return { ok: true, effective: n - r, markup: n, reduction: r };
  } finally {
    lock.releaseLock();
  }
}

function gcPhoneDepotProductId_(sheetId, sourceUrl) {
  const url = String(sourceUrl || '').trim();
  const match = /^https:\/\/(?:www\.)?phonedepothn\.com\/shop\/product-details\/(\d{1,20})\/?(?:[?#][^\s]*)?$/i.exec(url);
  if (match) return match[1];
  return !url && /^\d{1,20}$/.test(sheetId) ? sheetId : '';
}

function gcRefreshSupplierStock(id) {
  gcRequireOwner_();
  const ctx = gcSheet_();
  const safe = gcClean_(id);
  if (!/^[\w-]{1,65}$/.test(safe)) throw new Error('Referencia inválida.');
  const found = ctx.tab.getRange(2, 1, Math.max(1, ctx.tab.getLastRow() - 1), 1).createTextFinder(safe).matchEntireCell(true).findNext();
  if (!found) throw new Error('No se encontró el producto.');
  const row = found.getRow();
  const fields = ctx.tab.getRange(row, 1, 1, 11).getDisplayValues()[0];
  const providerId = gcPhoneDepotProductId_(safe, fields[9]);
  const barcode = String(fields[5]).trim();
  if (!providerId || !barcode) throw new Error('Falta el enlace de Phone Depot o el código de barras.');
  const response = UrlFetchApp.fetch('https://www.phonedepothn.com/server/api/e-comerce/productos-inicio-producto/' + providerId, {muteHttpExceptions:true});
  const record = gcPhoneDepotRecord_(response, providerId, barcode, fields[10]);
  if (!record) throw new Error('No se pudo confirmar la cantidad de esta referencia. Abrí la ficha original para revisarla.');
  const checked = new Date();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const current = ctx.tab.getRange(row, 1, 1, 11).getDisplayValues()[0];
    if (current[0].trim() !== safe || current[5].trim() !== barcode || current[10] !== fields[10] || gcPhoneDepotProductId_(safe, current[9]) !== providerId) throw new Error('El producto cambió. Volvé a buscarlo.');
    ctx.tab.getRange(row, 24, 1, 2).setValues([[record.stock, checked]]);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return {ok:true, stock:record.stock, available:record.stock >= 4, checkedAt:Utilities.formatDate(checked, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')};
}

function gcSetAllShipping(enabled) {
  gcRequireOwner_();
  if (typeof enabled !== 'boolean') throw new Error('Opción inválida');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ctx = gcSheet_();
    const num = Math.max(0, ctx.tab.getLastRow() - 1);
    let affected = 0;
    if (num) {
      const identifiers = ctx.tab.getRange(2, 1, num, 1).getDisplayValues();
      const updates = identifiers.map(function(row) {
        if (!String(row[0] || '').trim()) return [''];
        affected++;
        return [enabled ? 'SI' : 'NO'];
      });
      ctx.tab.getRange(2, 22, num, 1).setValues(updates);
    }
    SpreadsheetApp.flush();
    return { ok: true, count: affected, enabled: enabled };
  } finally {
    lock.releaseLock();
  }
}

function gcGetWatermarkSettings() {
  const ctx = gcSheet_();
  const settings = gcReadWatermark_(ctx.ss) || gcNormalizeWatermark_({
    watermarkImageUrl: 'https://gamercomayagua.github.io/gamercomayagua/assets/logo-gamer-comayagua.webp'
  });
  return { settings: settings };
}

function gcSaveWatermarkSettings(payload) {
  const ctx = gcSheet_();
  const settings = gcNormalizeWatermark_(payload || {});
  if (payload?.watermarkImageUrl && !settings.watermarkImageUrl) {
    throw new Error('Usá un enlace HTTPS directo o subí una imagen.');
  }
  if (settings.watermarkEnabled && !settings.watermarkImageUrl &&
      !(settings.watermarkText && settings.watermarkFontSize > 0)) {
    throw new Error('Escribí texto con tamaño mayor a cero o agregá una imagen.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const existing = ctx.ss.getSheetByName(GC_WATERMARK_TAB);
    if (existing && existing.getLastRow() > 0 && !gcReadWatermark_(ctx.ss)) {
      throw new Error('La pestaña Marca de agua web tiene una estructura distinta. Revisá sus encabezados.');
    }
    const sheet = existing || ctx.ss.insertSheet(GC_WATERMARK_TAB);
    const text = settings.watermarkText;
    const literal = /^[=']/.test(text) ? "'" + text : text;
    const values = [
      settings.watermarkEnabled, literal, settings.watermarkImageUrl, settings.watermarkFont,
      settings.watermarkFontSize, settings.watermarkCount, settings.watermarkOpacity, settings.watermarkLogoScale,settings.watermarkLineSpacing,settings.watermarkParagraphSpacing
    ];
    sheet.getRange('A1:B11').setValues([
      ['Ajuste', 'Valor'],
      ...GC_WATERMARK_KEYS.map((key, index) => [key, values[index]])
    ]);
    gcSyncStorefrontWatermark_(ctx.settings, settings);
    SpreadsheetApp.flush();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function gcSyncStorefrontWatermark_(control, settings) {
  if (!control) return;
  const expected = [
    'Marca de agua', 'Tamaño de marca de agua (%)', 'Cantidad de marcas', 'Opacidad de marca de agua (%)'
  ];
  const labels = control.getRange('A9:A12').getValues();
  const configLabel = control.getRange('A16').getValue();
  if (configLabel !== 'Configuración de marca de agua' ||
      expected.some((name, index) => labels[index][0] !== name)) return;

  const configCell = control.getRange('B16');
  const raw = configCell.getValue();
  let config = {};
  if (raw) {
    try {
      config = JSON.parse(String(raw));
    } catch (error) {
      throw new Error('La configuración de la tienda en Control Tienda!B16 no contiene JSON válido.');
    }
  }

  const text = settings.watermarkFontSize > 0 ? settings.watermarkText : '';
  const image = settings.watermarkImageUrl;
  const visible = settings.watermarkEnabled && settings.watermarkCount > 0 &&
    settings.watermarkOpacity > 0 && Boolean(text || image);
  control.getRange('B9:B12').setValues([
    [visible ? 'SI' : 'NO'],
    [image ? settings.watermarkLogoScale : 31],
    [settings.watermarkCount],
    [Math.round(settings.watermarkOpacity * 100)]
  ]);
  configCell.setValue(JSON.stringify({
    ...config,
    mode: image ? (text ? 'both' : 'image') : 'text',
    text: text,
    image: image,
    font: settings.watermarkFont,
    fontSize: settings.watermarkFontSize
  }));
}
