/** Instalar este archivo en el conector público y en el panel privado. */
const GC_WATERMARK_TAB = 'Marca de agua web';
const GC_WATERMARK_KEYS = [
  'Activada', 'Texto', 'Imagen', 'Tipografía', 'Tamaño de letra',
  'Cantidad', 'Opacidad', 'Tamaño del logo (%)', 'Interlineado', 'Espaciado de párrafo'
];
const GC_WATERMARK_FONTS = ['arial', 'verdana', 'georgia', 'times', 'courier', 'trebuchet', 'impact', 'poppins', 'inter', 'nunito', 'opensans', 'lato', 'montserrat'];
const GC_WATERMARK_IMAGE_LIMIT = 24000;

function gcWatermarkImage_(value) {
  const image = String(value || '').trim();
  const url = image.length <= 2000 && /^https:\/\/[\w.-]+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(image);
  const upload = image.length <= GC_WATERMARK_IMAGE_LIMIT &&
    /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(image);
  return url || upload ? image : '';
}

function gcWatermarkNumber_(value, min, max, fallback) {
  const number = value === '' || value == null ? NaN : Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function gcNormalizeWatermark_(settings) {
  const enabled = String(settings.watermarkEnabled).trim();
  return {
    watermarkEnabled: !/^(false|no|0|falso)$/i.test(enabled),
    watermarkText: String(settings.watermarkText == null ? '' : settings.watermarkText).trim().slice(0, 60),
    watermarkImageUrl: gcWatermarkImage_(settings.watermarkImageUrl),
    watermarkFont: GC_WATERMARK_FONTS.includes(settings.watermarkFont) ? settings.watermarkFont : 'arial',
    watermarkFontSize: gcWatermarkNumber_(settings.watermarkFontSize, 0, 1200, 24),
    watermarkCount: Math.round(gcWatermarkNumber_(settings.watermarkCount, 0, 9, 9)),
    watermarkOpacity: gcWatermarkNumber_(settings.watermarkOpacity, 0, 1, .04),
    watermarkLogoScale: gcWatermarkNumber_(settings.watermarkLogoScale, 5, 80, 31),
    watermarkLineSpacing: gcWatermarkNumber_(settings.watermarkLineSpacing, .8, 2, 1.15),
    watermarkParagraphSpacing: gcWatermarkNumber_(settings.watermarkParagraphSpacing, 0, 2, .4)
  };
}

function gcReadWatermark_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(GC_WATERMARK_TAB);
  if (!sheet || sheet.getLastRow() === 0) return null;
  return gcWatermarkSettingsFromRows_(sheet.getRange('A1:B11').getValues());
}

function gcWatermarkSettingsFromRows_(rows) {
  if (rows[0]?.[0] !== 'Ajuste' ||
      GC_WATERMARK_KEYS.slice(0, 8).some((key, index) => rows[index + 1]?.[0] !== key)) return null;
  const [, enabled, text, image, font, size, count, opacity, scale] = rows.map(row => row[1]);
  const hasSpacingRows = rows[9]?.[0] === 'Interlineado' && rows[10]?.[0] === 'Espaciado de párrafo';
  const lineSpacing = hasSpacingRows ? rows[9][1] : 1.15;
  const paragraphSpacing = hasSpacingRows ? rows[10][1] : .4;
  return gcNormalizeWatermark_({
    watermarkEnabled: enabled, watermarkText: text, watermarkImageUrl: image, watermarkFont: font,
    watermarkFontSize: size, watermarkCount: count, watermarkOpacity: opacity, watermarkLogoScale: scale,
    watermarkLineSpacing: lineSpacing, watermarkParagraphSpacing: paragraphSpacing
  });
}

function gcPublicWatermark_(spreadsheet) {
  return gcPublicWatermarkSettings_(gcReadWatermark_(spreadsheet));
}

function gcPublicWatermarkSettings_(settings) {
  if (!settings) return null;
  const text = settings.watermarkFontSize > 0 ? settings.watermarkText : '';
  const image = settings.watermarkImageUrl;
  const opacity = settings.watermarkOpacity * 100;
  return {
    enabled: settings.watermarkEnabled && Boolean(text || image) && settings.watermarkCount > 0 && opacity > 0,
    photos: true,
    quotes: true,
    mode: image ? (text ? 'combined' : 'image') : 'text',
    text: text,
    image: image,
    font: settings.watermarkFont,
    fontSize: settings.watermarkFontSize,
    lineSpacing: settings.watermarkLineSpacing,
    paragraphSpacing: settings.watermarkParagraphSpacing,
    size: image ? settings.watermarkLogoScale : 31,
    quantity: settings.watermarkCount,
    opacity: opacity,
    photoOpacity: opacity,
    angle: -26,
    layout: 'grid',
    color: '#142348'
  };
}
