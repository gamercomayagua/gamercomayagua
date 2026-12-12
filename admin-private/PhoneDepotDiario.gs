const GC_PD_SITE = 'https://www.phonedepothn.com';
const GC_PD_INDEX = 'https://raw.githubusercontent.com/gamercomayagua/gamercomayagua/main/data/phone-depot-referencias.json';
const GC_PD_TZ = 'America/Tegucigalpa';
const GC_PD_BATCH = 48;
const GC_PD_STATE = 'gc-phone-depot-diario';

function gcSincronizarPhoneDepotDiario_() {
  const actor = String(Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  if (actor !== GC_PRIVATE_OWNER) throw new Error('La sincronización requiere al propietario del catálogo.');

  const clock = new Date();
  const day = Utilities.formatDate(clock, GC_PD_TZ, 'yyyy-MM-dd');
  const hour = Number(Utilities.formatDate(clock, GC_PD_TZ, 'H'));
  if (hour < 2) return;
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const state = JSON.parse(props.getProperty(GC_PD_STATE) || '{}');
    const progress = state.day === day ? state : {day: day, cursor: 0, updated: 0, added: 0, skipped: 0};
    if (progress.finished || progress.retryAt > clock.getTime()) return;
    const ss = SpreadsheetApp.openById(GC_PRIVATE_SHEET_ID);
    const sheet = ss.getSheetByName(GC_PRIVATE_TAB);
    if (!sheet) throw new Error('No existe la pestaña Catalogo');
    const data = gcPhoneDepotCatalogRows_(sheet);
    const discovery = gcPhoneDepotDiscovery_(clock);
    const refs = [...new Set([...data.products.keys(), ...discovery])].sort((a, b) => Number(a) - Number(b));
    const next = refs.filter(id => Number(id) > progress.cursor).slice(0, GC_PD_BATCH);
    if (!next.length) {
      progress.finished = true;
      props.setProperty(GC_PD_STATE, JSON.stringify(progress));
      console.log(JSON.stringify(progress));
      return;
    }

    for (let offset = 0; offset < next.length; offset += 4) {
      const ids = next.slice(offset, offset + 4);
      const results = UrlFetchApp.fetchAll(ids.map(id => ({
        url: GC_PD_SITE + '/server/api/e-comerce/productos-inicio-producto/' + id,
        muteHttpExceptions: true
      })));
      if (results.some(result => result.getResponseCode() === 429 ||
          result.getResponseCode() === 403) ||
          results.every(result => result.getResponseCode() >= 500)) {
        progress.retryAt = Date.now() + 3600000;
        props.setProperty(GC_PD_STATE, JSON.stringify(progress));
        console.warn('Phone Depot no está disponible. Se retomará la sincronización en una hora.');
        break;
      }
      const added = [];
      results.forEach((response, index) => {
        const id = ids[index];
        const old = data.products.get(id);
        const record = gcPhoneDepotRecord_(response, id, old?.code, old?.photo);
        if (!record) {
          progress.skipped++;
        } else if (old) {
          if (sheet.getRange(old.row, 1).getDisplayValue().trim() !== old.sheetId) {
            throw new Error('La tabla cambió durante la verificación.');
          }
          sheet.getRange(old.row, 24, 1, 2).setValues([[record.stock, clock]]);
          progress.updated++;
        } else if (!data.codes.has(record.code) && record.name && record.category && record.subcategory && record.price > 0) {
          data.codes.add(record.code);
          added.push(record);
          progress.added++;
        } else {
          progress.skipped++;
        }
        progress.cursor = Number(id);
      });
      if (added.length) gcPhoneDepotAppend_(ss, sheet, data, added, clock);
      SpreadsheetApp.flush();
      props.setProperty(GC_PD_STATE, JSON.stringify(progress));
      if (offset + ids.length < next.length) Utilities.sleep(250);
    }
  } finally {
    lock.releaseLock();
  }
}

function gcPhoneDepotCatalogRows_(sheet) {
  const length = Math.max(0, sheet.getLastRow() - 1);
  const rows = length ? sheet.getRange(2, 1, length, 11).getDisplayValues() : [];
  const products = new Map();
  const codes = new Set();
  let lastProductRow = 1;
  rows.forEach((cells, index) => {
    const sheetId = cells[0].trim();
    const code = cells[5].trim();
    const link = /^https:\/\/(?:www\.)?phonedepothn\.com\/shop\/product-details\/(\d{1,20})(?:[/?#]|$)/i.exec(cells[9]);
    const id = link?.[1] || (/^\d{1,20}$/.test(sheetId) ? sheetId : '');
    if (sheetId) lastProductRow = index + 2;
    if (code) codes.add(code);
    if (id && code && sheetId && !products.has(id)) products.set(id, {row: index + 2, code: code, photo: cells[10].trim(), sheetId: sheetId});
  });
  return {products: products, codes: codes, lastProductRow: lastProductRow};
}

function gcPhoneDepotDiscovery_(clock) {
  try {
    const response = UrlFetchApp.fetch(GC_PD_INDEX, {muteHttpExceptions: true});
    if (response.getResponseCode() !== 200) return [];
    const source = JSON.parse(response.getContentText());
    const age = clock.getTime() - Date.parse(source.checkedAt);
    if (!Array.isArray(source.ids) || !Number.isFinite(age) || age < 0 || age > 36 * 3600000) return [];
    return source.ids.map(String).filter(id => /^\d{1,20}$/.test(id));
  } catch (error) {
    console.warn('No se pudo leer el índice de novedades. Se actualizará el catálogo existente.');
    return [];
  }
}

function gcPhoneDepotStock_(product, barcode, photo) {
  if (!barcode || !Array.isArray(product?.inventarios_ecommerce)) return null;
  const groups = new Map();
  const matches = new Set();
  const pictures = new Set();
  const seen = new Set();
  for (const item of product.inventarios_ecommerce) {
    if (item.id == null || !Array.isArray(item.precios) || !item.precios.length) return null;
    const inventoryId = String(item.id);
    if (seen.has(inventoryId)) continue;
    seen.add(inventoryId);
    const variation = item.color ? ['color', item.color] : item.peso ? ['peso', item.peso] : item.talla ? ['talla', item.talla] : [];
    const size = item.talla ? ['talla', item.talla] : item.peso ? ['peso', item.peso] : [];
    if (size.length) size.push(String(item.precios[0].precio_venta));
    const key = JSON.stringify([variation, size]);
    const units = Number(item.cantidad_disponible);
    if (item.cantidad_disponible == null || item.cantidad_disponible === '' || !Number.isSafeInteger(units) || units < 0) return null;
    groups.set(key, (groups.get(key) || 0) + units);
    if (item.precios.some(price => String(price.codigo_barra || '').trim() === barcode)) matches.add(key);
    const image = item.producto_color_codigo;
    if (photo && image && (image.url_image === photo || image.url_image_original === photo)) pictures.add(key);
  }
  const candidates = matches.size ? [...matches] : String(product.codigo_barra || '').trim() === barcode ? [...groups.keys()] : [];
  const selected = candidates.length > 1 ? candidates.filter(key => pictures.has(key)) : candidates;
  if (selected.length !== 1) return null;
  const units = groups.get(selected[0]);
  return Number.isSafeInteger(units) && units <= 1000000 ? units : null;
}

function gcPhoneDepotRecord_(response, id, barcode, photo) {
  if (response.getResponseCode() !== 200) return null;
  let envelope;
  try { envelope = JSON.parse(response.getContentText()); }
  catch (error) { return null; }
  if (envelope.hasError) return null;
  const product = Array.isArray(envelope.data) ? envelope.data[0] : envelope.data;
  if (String(product?.id) !== id || !Array.isArray(product.inventarios_ecommerce)) return null;
  const code = String(barcode || product.codigo_barra || '').trim();
  if (!code) return null;
  if (barcode) {
    const stock = gcPhoneDepotStock_(product, code, photo);
    return stock == null ? null : {id: id, code: code, stock: stock};
  }
  const exact = product.inventarios_ecommerce.flatMap(item => (Array.isArray(item.precios) ? item.precios : [])
    .filter(price => String(price.codigo_barra || '').trim() === code)
    .map(price => ({item: item, price: price})));
  const unique = new Map();
  exact.forEach(entry => {
    if (entry.item.id != null) unique.set(String(entry.item.id), entry);
  });
  if (unique.size !== 1) return null;
  const {item, price} = unique.values().next().value;
  if (item.cantidad_disponible == null || item.cantidad_disponible === '') return null;
  const units = Number(item.cantidad_disponible);
  if (!Number.isInteger(units) || units < 0 || units > 1000000) return null;
  const image = String(product.imagen?.url || '');
  return {
    id: id,
    code: code,
    stock: units,
    name: gcPhoneDepotCell_(product.nombre_producto || product.nombre_producto_full || product.descripcion, 260),
    category: gcPhoneDepotCell_(product.categoria_producto?.nombre_categoria, 120),
    subcategory: gcPhoneDepotCell_(product.sub_categoria_producto?.nombre_subcategoria, 140),
    description: gcPhoneDepotCell_(product.descripcion, 1000),
    sku: gcPhoneDepotCell_(product.sku, 120),
    price: Number(price.precio_venta),
    image: /^https:\/\/phone-depot-cdn\.ingeniacode\.com\/images\//i.test(image) ? image : ''
  };
}

function gcPhoneDepotCell_(value, max) {
  const clean = String(value || '').trim().slice(0, max);
  return /^[=+\-@']/.test(clean) ? "'" + clean : clean;
}

function gcPhoneDepotAppend_(ss, sheet, data, records, checkedAt) {
  const start = data.lastProductRow + 1;
  const end = start + records.length - 1;
  if (end > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), end - sheet.getMaxRows());
  sheet.getRange(start, 1, records.length, 1).setNumberFormat('@');
  sheet.getRange(start, 6, records.length, 1).setNumberFormat('@');
  sheet.getRange(start, 1, records.length, 11).setValues(records.map(product => [
    product.id, product.name, product.price, product.sku, '', gcPhoneDepotCell_(product.code, 120),
    product.category, product.subcategory, product.description,
    GC_PD_SITE + '/shop/product-details/' + product.id, product.image
  ]));
  const decimal = new Intl.NumberFormat(ss.getSpreadsheetLocale().replace('_', '-')).format(1.1);
  const sep = decimal.includes(',') ? ';' : ',';
  const formulas = records.map((_, index) => {
    const row = start + index;
    return ["=IF(LEN(T" + row + ")" + sep + "T" + row + sep +
      "ROUNDUP(C" + row + "*(1+'Control Tienda'!$B$4/100)))"];
  });
  sheet.getRange(start, 21, records.length, 1).setFormulas(formulas);
  sheet.getRange(start, 24, records.length, 2).setValues(records.map(product => [product.stock, checkedAt]));
  data.lastProductRow = end;
}
