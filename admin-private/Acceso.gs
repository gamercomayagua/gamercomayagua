// Solo en el proyecto privado, desplegado para usuarios con cuenta Google.
function gcProp_(name) {
  return (PropertiesService.getScriptProperties().getProperty(name) || '').trim();
}

function gcTrusted_(email) {
  const allowed = gcProp_('GC_CORREOS').toLowerCase().split(/[\s,;]+/);
  return !!email && (email === GC_PRIVATE_OWNER || allowed.includes(email));
}

function gcActor_() {
  const key = Session.getTemporaryActiveUserKey();
  if (!key) throw new Error('Iniciá sesión con Google.');
  return 'admin:' + key;
}

function gcAuthorized_() {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (gcTrusted_(email)) return true;
  const cached = CacheService.getScriptCache().get(gcActor_());
  if (!cached) return false;
  if (cached.startsWith('google:')) return gcTrusted_(cached.slice(7));
  return !!gcProp_('GC_PIN') && cached === gcPinSession_();
}

function gcPinSession_() {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(gcActor_(), gcProp_('GC_PIN')));
}

function gcEntrar(pin) {
  const key = gcActor_(), cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const attempts = Number(cache.get(key + ':tries') || 0);
    if (attempts >= 5) throw new Error('Esperá 15 minutos antes de reintentar.');
    const secret = gcProp_('GC_PIN');
    if (!/^\d{6,12}$/.test(secret)) throw new Error('Falta configurar GC_PIN en el proyecto privado.');
    if (typeof pin !== 'string' || pin !== secret) {
      cache.put(key + ':tries', String(attempts + 1), 900);
      throw new Error('PIN incorrecto.');
    }
    cache.remove(key + ':tries');
    cache.put(key, gcPinSession_(), 21600);
    return true;
  } finally { lock.releaseLock(); }
}

// Google puede ocultar el correo al ejecutar como propietario.
// En ese caso se puede verificar mediante OAuth sin confiar en datos del navegador.
function gcGoogleUrl_() {
  const client = gcProp_('GC_CLIENT_ID');
  if (!client || !gcProp_('GC_CLIENT_SECRET')) return '';
  const state = Utilities.getUuid();
  CacheService.getScriptCache().put('oauth:' + state, gcActor_(), 600);
  return 'https://accounts.google.com/o/oauth2/v2/auth?response_type=code&scope=openid%20email&prompt=select_account&client_id=' +
    encodeURIComponent(client) + '&redirect_uri=' + encodeURIComponent(ScriptApp.getService().getUrl()) + '&state=' + state;
}

function gcVerifyGoogle_(params) {
  const cache = CacheService.getScriptCache(), key = 'oauth:' + params.state;
  if (!params.state || !params.code || cache.get(key) !== gcActor_()) return;
  cache.remove(key);
  const token = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method:'post', muteHttpExceptions:true, payload:{
      code:params.code, client_id:gcProp_('GC_CLIENT_ID'), client_secret:gcProp_('GC_CLIENT_SECRET'),
      redirect_uri:ScriptApp.getService().getUrl(), grant_type:'authorization_code'
    }
  });
  if (token.getResponseCode() !== 200) return;
  const info = UrlFetchApp.fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers:{Authorization:'Bearer ' + JSON.parse(token.getContentText()).access_token}, muteHttpExceptions:true
  });
  if (info.getResponseCode() !== 200) return;
  const data = JSON.parse(info.getContentText());
  const email = String(data.email || '').trim().toLowerCase();
  if (data.email_verified === true && gcTrusted_(email)) cache.put(gcActor_(), 'google:' + email, 21600);
}

function doGet(e) {
  const params = e && e.parameter || {};
  if (params.code) {
    try { gcVerifyGoogle_(params); } catch (_) { /* Permitir acceso con PIN. */ }
  }
  const template = HtmlService.createTemplateFromFile('Panel');
  template.authorized = gcAuthorized_();
  template.googleUrl = template.authorized ? '' : gcGoogleUrl_();
  template.recognition = !!gcProp_('GEMINI_API_KEY');
  return template.evaluate().setTitle('Gamer Comayagua | Administración privada')
    .addMetaTag('viewport','width=device-width,initial-scale=1');
}
