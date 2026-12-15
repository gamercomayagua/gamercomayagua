(function () {
  'use strict';
  const styles = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Nunito+Sans:wght@400;600;700;800&family=Open+Sans:wght@400;600;700;800&family=Poppins:wght@400;500;600;700;800&family=Lato:wght@400;700;900&family=Montserrat:wght@400;500;600;700;800&display=swap');
.gc-watermark{position:absolute;inset:0;pointer-events:none;overflow:hidden;container-type:size;z-index:1}
.gc-watermark .gc-mark{position:absolute;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.15em;transform:translate(-50%,-50%) rotate(var(--mark-turn));text-align:center;line-height:1.1}
.gc-watermark .gc-mark img{display:block;width:100%;height:auto;max-height:100%;margin:0;padding:0;object-fit:contain}
.gc-watermark .gc-mark-text{display:block;text-align:center;color:var(--mark-color,#26384f);-webkit-text-stroke:.04em var(--mark-outline,rgba(255,255,255,.92));paint-order:stroke fill;text-shadow:none;font-size:inherit;max-width:100%;font-weight:700;font-family:var(--mark-font,system-ui,sans-serif);letter-spacing:.005em;flex:none;line-height:var(--mark-leading,1.15)}
.gc-watermark.gc-label .gc-mark-text{padding:0;background:none;color:#fff;-webkit-text-stroke:.055em rgba(10,20,36,.6);text-shadow:0 .045em .1em #081628,0 0 .18em #081628aa;max-width:none;font-weight:650;letter-spacing:-.02em}
.gc-watermark.gc-label .gc-mark-line:last-child:not(:first-child){font-size:.82em;font-variant-numeric:tabular-nums;letter-spacing:.115em;margin-top:.16em;font-weight:550}
.gc-watermark .gc-mark-line{display:block;white-space:nowrap}
.gc-watermark .gc-mark-line.gc-mark-paragraph{margin-top:var(--mark-paragraph-gap,.4em)}
.gc-watermark .gc-mark-combined img{max-height:52%;width:75%;flex-shrink:1}
`;
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const number = (value, min, max, fallback) => {
    const n = value === '' || value == null ? NaN : Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const fonts = {
    arial: 'Arial, sans-serif', verdana: 'Verdana, sans-serif', georgia: 'Georgia, serif',
    times: 'Times New Roman, serif', poppins: 'Poppins, sans-serif', inter: 'Inter, sans-serif',
    nunito: 'Nunito Sans, sans-serif', opensans: 'Open Sans, sans-serif', lato: 'Lato, sans-serif', montserrat: 'Montserrat, sans-serif'
  };
  function imageUrl(value) {
    if (typeof value === 'string' && value.length <= 24000 &&
        /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
    try {
      const url = new URL(value, location.href);
      return url.protocol === 'https:' ? url.href : '';
    } catch (error) { return ''; }
  }
  let measure;
  const fittedLabels = new Map();
  function fitLabel(text, combined, fontFamily, lineSpacing, paragraphSpacing) {
    const key = JSON.stringify([combined, fontFamily, text, lineSpacing, paragraphSpacing]);
    if (fittedLabels.has(key)) return fittedLabels.get(key);
    if (!measure) measure = document.createElement('canvas').getContext('2d');
    if (measure) measure.font = '750 100px ' + fontFamily;
    const width = value => measure ? measure.measureText(value).width / 100 : Array.from(value).length;
    const brandMatch = text.trim().match(/^gamer(?:[\s._-]+comayagua)?(?:[\s._-]+(.+))?$/i);
    const brandLines = brandMatch ? ['Gamer', 'Comayagua'].concat(brandMatch[1] ? [brandMatch[1].trim()] : []) : null;
    const paragraphs = brandLines ? [brandLines] : text.split(/\n\s*\n/).map(p => p.split(/\n/).map(line => line.trim()).filter(Boolean)).filter(p => p.length);
    const maxHeight = combined ? .48 : .91, maxWidth = .86;
    function wrap(scale) {
      const result = [];
      let overflow = false;
      paragraphs.forEach((paragraph, paragraphIndex) => {
        let firstLineInParagraph = true;
        paragraph.forEach(rawLine => {
          let line = '';
          const pushLine = () => {
            if (!line) return;
            result.push({text:line, paragraphStart:paragraphIndex > 0 && firstLineInParagraph});
            firstLineInParagraph = false;
            line = '';
          };
          rawLine.split(/\s+/).forEach(word => {
            if (width(word) * scale > maxWidth) { overflow = true; return; }
            const candidate = line ? line + ' ' + word : word;
            if (line && width(candidate) * scale > maxWidth) pushLine();
            line = line ? line + ' ' + word : word;
          });
          pushLine();
        });
      });
      const maxLines = combined ? 3 : 6;
      if (overflow || !result.length || result.length > maxLines || result.some(line => width(line.text) * scale > maxWidth)) return null;
      const gaps = result.filter(line => line.paragraphStart).length;
      const height = result.length * lineSpacing * scale + gaps * paragraphSpacing * scale;
      return height <= maxHeight ? result : null;
    }
    let lo = 0, hi = combined ? .22 : .38;
    for (let step = 0; step < 18; step++) {
      const middle = (lo + hi) / 2;
      if (wrap(middle)) lo = middle;
      else hi = middle;
    }
    const lines = wrap(lo);
    if (!lines) return null;
    const label = {scale:lo, html:'<span class="gc-mark-text" style="--mark-leading:' + lineSpacing + ';--mark-paragraph-gap:' + paragraphSpacing + 'em">' +
      lines.map(line => '<span class="gc-mark-line' + (line.paragraphStart ? ' gc-mark-paragraph' : '') + '">' + escape(line.text) + '</span>').join('') + '</span>'};
    if (fittedLabels.size >= 40) fittedLabels.clear();
    fittedLabels.set(key, label);
    return label;
  }
  function markup(settings, fallbackImage) {
    if (!settings || !settings.enabled) return '';
    const size = number(settings.size, 5, 80, 28);
    let count = Math.round(number(settings.quantity, 0, 6, 6));
    const opacity = number(settings.opacity, 0, 100, 15) / 100;
    if (!count || !opacity) return '';
    let angle = number(settings.angle, -180, 180, 0);
    
    const placeX = number(settings.x, 0, 100, 50) / 100;
    const placeY = number(settings.y, 0, 100, 50) / 100;
    const configuredText = String(settings.text || '').slice(0, 100).trim();
    // Complete the shortened value returned by the older public connector.
    const text = /^gamer$/i.test(configuredText) ? 'Gamer Comayagua 3151-7755' : configuredText || 'Gamer Comayagua 3151-7755';
    let color = '#243a52';
    const mode = settings.mode || 'image';
    const image = mode === 'text' ? '' : (settings.image && imageUrl(settings.image));
    // Presets use the existing photo count control, including the legacy six-copy pattern.
    const badge = !image && /^gamer(?:[\s._-]+comayagua)?(?:[\s._-]+3151[- ]?7755)?$/i.test(text);

    if(badge){

      color='#fff';
      angle=number(settings.signatureAngle,-45,45,count===1?0:count===2?-17:-24);
    }
    const radians = angle * Math.PI / 180;
    const rotationFit = Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians));
    const fontFamily = Object.prototype.hasOwnProperty.call(fonts, settings.font) ? fonts[settings.font] : 'system-ui, sans-serif';
    const lineSpacing = number(settings.lineSpacing, .8, 2, 1.15);
    const paragraphSpacing = number(settings.paragraphSpacing, 0, 2, .4);
    const label = mode==='image' && image && !configuredText ? null : fitLabel(text, Boolean(image), fontFamily, lineSpacing, paragraphSpacing);
    if (!image && !label) return '';
    const badgeText='<span class="gc-mark-text" style="--mark-leading:1.12"><span class="gc-mark-line">Gamer Comayagua</span><span class="gc-mark-line">3151-7755</span></span>';
    const content = badge ? badgeText : (image ? '<img src="' + escape(image) + '" alt="">' : '') + (label ? label.html : '');
    const columns = settings.layout === 'row' ? count : settings.layout === 'column' ? 1 : Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / columns);
    const cellW = Math.min(size + 5, 94 / columns);
    const cellH = Math.min(size + (rows === 2 ? 13 : 5), 94 / rows);
    const groupW = cellW * columns;
    const groupH = cellH * rows;
    const left = 3 + (94 - groupW) * placeX;
    const top = 3 + (94 - groupH) * placeY;
    const fontSize = number(settings.fontSize, 0, 1200, 24);
    const maxFont = 1200;
    const spots=[[],[[50,83]],[[27,28],[73,72]],[[26,23],[50,50],[74,77]],[[26,24],[74,24],[26,76],[74,76]],[[26,19],[74,19],[50,50],[26,81],[74,81]],[[26,18],[74,18],[26,50],[74,50],[26,82],[74,82]]];
    const marks = Array.from({length: count}, (_, index) => {
      const row = Math.floor(index / columns);
      const rowCount = Math.min(columns, count - row * columns);
      const x = badge ? (settings.mirror?100-spots[count][index][0]:spots[count][index][0]) : left + (columns - rowCount) * cellW / 2 + (index % columns + .5) * cellW;
      const y = badge ? spots[count][index][1] : top + (row + .5) * cellH;
      const unit = badge ? (count===1?60:46) : image ? Math.min(size, cellW * .89, cellH * .89) / rotationFit
        : Math.min(30, cellW * .96, cellH * .96) / rotationFit;
      const combined = image && label ? ' gc-mark-combined' : '';
      const font = label ? unit * label.scale : unit * .18;
      const scale = badge ? number(settings.sizes?.[index],25,130,(count===3||count===5)&&index===(count-1)/2?70:100)/100 : 1;
      const relativeFont = badge ? Math.min(count===1?5.2:4.55,scale * Math.min(unit/11.5, (count===1?4.2:count>=4?3.05:3.55)*Math.max(.65,Math.min(1.12,fontSize/8)))) : settings.fontSize == null ? font : Math.min(font, Math.max(.1, fontSize * 150 / 360));
      return '<div class="gc-mark' + combined + '" style="left:' + x + '%;top:' + y +
        '%;width:' + unit + 'cqmin;height:' + unit + 'cqmin;font-size:min(' + relativeFont + 'cqmin,' + maxFont + 'px);--mark-font:' + fontFamily + ';--mark-turn:' + angle +
        'deg">' + content + '</div>';
    }).join('');
    const strength=opacity;
    return '<div class="gc-watermark'+(badge?' gc-label':'')+'" aria-hidden="true" style="opacity:' + strength + ';color:' + color + ';--mark-color:' + color + ';--mark-outline:rgba(255,255,255,.9)">' + marks + '</div>';
  }
  function applyStyles() {
    if (document.getElementById('gc-mark-styles')) return;
    const style = document.createElement('style');
    style.id = 'gc-mark-styles';
    style.textContent = styles;
    document.head.appendChild(style);
  }
  window.GC_MARKS = {markup, styles, applyStyles};
})();
