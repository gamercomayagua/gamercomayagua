/** Proyecto público independiente. Instalar también MarcaDeAgua.gs. */
const GC_OWN_PUBLIC_SHEET = '1nz1_FtExSD9Z7wgZ9WKaz94_PCX1rX49bUGBuKIw8S8';
const GC_OWN_PUBLIC_TAB = 'Productos propios';
const GC_OWN_PUBLIC_HEADERS = [
  'ID', 'Código', 'Nombre', 'Categoría', 'Descripción', 'Foto', 'Precio', 'Oferta',
  'Existencias', 'Activo', 'Envío gratis', 'Pago al recibir'
];

function doGet(e) {
  const callback = String(e?.parameter?.callback || '');
  if (!/^gcPublic_[a-z0-9]{4,32}$/.test(callback)) {
    return ContentService.createTextOutput(JSON.stringify({ok: false})).setMimeType(ContentService.MimeType.JSON);
  }
  let response;
  try {
    const {valueRanges} = Sheets.Spreadsheets.Values.batchGet(GC_OWN_PUBLIC_SHEET, {
      ranges: ["'" + GC_OWN_PUBLIC_TAB + "'!A1:M", "'" + GC_WATERMARK_TAB + "'!A1:B9"],
      valueRenderOption: 'UNFORMATTED_VALUE'
    });
    response = gcReadPublishedOwnCatalog_(valueRanges[0].values || []);
    const watermark = gcPublicWatermarkSettings_(gcWatermarkSettingsFromRows_(valueRanges[1].values || []));
    if (watermark) response.store = {watermark: watermark};
  } catch (error) {
    console.error(error);
    response = {ok: false};
  }
  return ContentService.createTextOutput(callback + '(' + JSON.stringify(response) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function gcOwnPublicImages_(image, gallery) {
  const valid = value => /^https:\/\/[^\s]+$/i.test(String(value || ''))
    ? String(value).slice(0, 1200) : '';
  const photos = [valid(image)];
  try {
    const extra = typeof gallery === 'string' ? JSON.parse(gallery) : gallery;
    if (Array.isArray(extra)) photos.push(...extra.map(valid));
  } catch (error) {}
  return [...new Set(photos.filter(Boolean))].slice(0, 7);
}

function gcReadPublishedOwnCatalog_(values) {
  const response = {ok: true, catalogSchemaVersion: 3, products: [], inactiveIds: []};
  if (!values.length) return response;
  const [headers, ...rows] = values;
  if (GC_OWN_PUBLIC_HEADERS.some((key, index) => headers[index] !== key)) {
    throw new Error('Encabezados del catálogo propio no reconocidos.');
  }
  const seen = new Set();
  for (const [rawId, code, name, category, description, image, price, promoPrice, stock, active, free, cod, gallery] of rows) {
    const id = String(rawId);
    if (!/^[\w-]{1,43}$/.test(id) || !name || seen.has(id)) continue;
    seen.add(id);
    if (active !== true) {
      response.inactiveIds.push(id);
      continue;
    }
    const images = gcOwnPublicImages_(image, gallery);
    response.products.push({
      id: id,
      active: true,
      code: String(code || '').slice(0, 120),
      name: String(name).slice(0, 260),
      category: String(category || '').slice(0, 120),
      description: String(description || '').slice(0, 1000),
      image: images[0] || '',
      images: images,
      price: Number.isFinite(price) && price > 0 ? price : null,
      promoPrice: Number.isFinite(promoPrice) && promoPrice > 0 && promoPrice < price ? promoPrice : null,
      stock: Number.isInteger(stock) && stock >= 0 ? stock : null,
      freeShipping: free === true,
      codAllowed: cod === true
    });
  }
  return response;
}
