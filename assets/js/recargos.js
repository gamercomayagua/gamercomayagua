(() => {
  // El importe base y el resultado se expresan en centavos.
  function parse(value) {
    const s = String(value).trim().replace(',', '.');
    if (/^L\s*\d{1,7}$/i.test(s)) return {fixed:Number(s.slice(1))*100};
    if (/^\d{1,3}(\.\d{1,2})?%?$/.test(s)) {
      const rate = Math.round(parseFloat(s)*100);
      if (rate <= 10000) return {rate};
    }
    return null;
  }
  function fee(method, base, config=window.GC_RECARGOS) {
    if (base === null) return null;
    const rule = parse(config?.[method]);
    if (!rule) return null;
    if (rule.fixed !== undefined) return rule.fixed;
    const numerator = base*rule.rate;
    return method==='tigo'
      ? Math.ceil((base*10000+numerator)/1000000)*100-base
      : Math.ceil(numerator/1000000)*100;
  }
  window.gcFee = fee;
})();
