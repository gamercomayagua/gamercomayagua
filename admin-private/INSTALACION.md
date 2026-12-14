# Administrador de Gamer Comayagua

**El administrador de producción se mantiene en Google Apps Script.** La versión 48 se publicó el 14 de diciembre de 2026. El proyecto privado contiene cotizaciones, gestión de retirados, ajustes de precios, lectura de etiquetas y control de acceso propios. No lo sobrescribas con esta carpeta. La carpeta sirve de referencia para una instalación independiente.

- [Abrir el administrador](https://script.google.com/macros/s/AKfycbxUw8zvghIGOlkg-xcVEktgBdZ1NotTdsy1YkedWkbg42qxI7sps9RAXY67F9-YyCdcXQ/exec)
- Para hacer cambios en producción, abrí el proyecto privado en [Apps Script](https://script.google.com/home) y probá la implementación de prueba. Conservá el hash del PIN y la lista privada de cuentas. El acceso requiere cuenta de Google. Si Google oculta el correo, se solicita el PIN.
- El formulario de alta procesa imágenes en orden, lee la primera etiqueta con Drive y permite abrir la portada en Lens. La identificación visual opcional requiere GEMINI_API_KEY en las propiedades privadas del proyecto. Si se habilita, la primera imagen de cada lote con lectura activada se envía a Gemini y puede consumir cuota. Revisá los textos antes de guardar.
- Para volver al panel anterior, seleccioná la versión 47 y restaurá el acceso Solo yo. Comprobá la URL al cambiar los permisos.

## Referencia para otro proyecto

El enlace de la tienda abre una implementación de Apps Script. Guardar código en GitHub no actualiza esa implementación.

## Proyecto privado

1. Entrá en [Apps Script](https://script.google.com/home) con la cuenta propietaria. Localizá el proyecto cuya implementación termina en la misma URL que el administrador. Guardá una versión de respaldo. Si hay funciones adicionales en el proyecto activo, comparalas antes de actualizar.
2. Actualizá [Codigo.gs](Codigo.gs), [ProductosPropios.gs](ProductosPropios.gs) y [Panel.html](Panel.html). Agregá [Acceso.gs](Acceso.gs) y [Fotos.gs](Fotos.gs). Conservá [PhoneDepotDiario.gs](PhoneDepotDiario.gs) y [MarcaDeAgua.gs](../apps-script/MarcaDeAgua.gs). Debe quedar un solo doGet, en Acceso.gs. Mantené separados los proyectos públicos de lectura.
3. Revisá que cada función adicional invocable desde el navegador valide gcRequireOwner_() antes de leer o escribir. Esto incluye gcUploadPanelImage y gcFetchImageBase64 si existen. Las funciones auxiliares privadas deben terminar en guion bajo. Mantené la implementación restringida hasta verificar esto.
4. En **Configuración del proyecto → Propiedades de la secuencia de comandos**, guardá los valores privados de la tabla. Nunca los pongás en HTML ni GitHub.

| Propiedad | Valor |
| --- | --- |
| GC_CORREOS | Los nueve correos separados por comas. La cuenta propietaria configurada mantiene el acceso. |
| GC_PIN | De 6 a 12 dígitos. Si falta, no se permite el acceso por PIN. |
| GC_CARPETA_FOTOS | ID de una carpeta de Drive para fotos de productos si no existe gcUploadPanelImage. Se comparte cada archivo subido con quien tenga el enlace, incluso si se descarta la edición. La carpeta no se comparte. |
| GEMINI_API_KEY | Clave de Gemini para activar la lectura de fotos. Sin clave, el editor sigue disponible con captura manual. |
| GC_MODELO | Opcional. Modelo de Gemini con visión y generateContent. Por defecto se usa gemini-flash-latest. |
| GC_CLIENT_ID y GC_CLIENT_SECRET | Cliente web OAuth de Google para verificar las cuentas cuyo correo oculte Apps Script. |

## Acceso

- Configurá un [cliente web OAuth](https://console.cloud.google.com/auth/clients) con la URL exacta que devuelve ScriptApp.getService().getUrl() como URI de redirección. Habilitá las cuentas externas permitidas en la audiencia del cliente. Si el cliente está en pruebas, agregá los correos como usuarios de prueba.
- En **Implementar → Administrar implementaciones → Editar**, elegí **Nueva versión**, ejecutá como propietario y permití únicamente usuarios con cuenta de Google. Evitá el acceso anónimo. Autorizá los permisos. Si el dominio escolar impide usuarios externos, se necesita autorización del dominio. Una URL limitada a la organización puede requerir actualizar los enlaces en admin.html y admin/index.html con la URL de implementación para todas las cuentas.
- Si Google entrega un correo autorizado se abre el panel. Si lo oculta, usá **Verificar cuenta de Google**. Una cuenta sin verificar o fuera de la lista requiere PIN. El PIN da acceso de administración completo. Hay cinco intentos por usuario antes de una pausa de 15 minutos. Las sesiones en caché duran hasta seis horas y pueden vencer antes.
- Probá la cuenta propietaria, una de Gmail autorizada y una ajena antes de dar por terminada la instalación. Si algo falla, volvé a la versión anterior y al acceso restringido.

## Fotos y catálogo

- Comprobá que Productos propios tenga los encabezados de A a L de ProductosPropios.gs y que M esté libre o contenga la galería en JSON. El conector público de productos propios debe leer hasta M. El proveedor usa una foto en K. El administrador nunca combina existencias por coincidencia de nombre.
- Probá con una ficha de prueba. Subí dos fotos, cambiá la principal y comprobá la marca, el orden y la visibilidad del enlace en una ventana privada. La institución puede restringir los enlaces públicos de Drive.
- Al activar la lectura se envía la primera foto procesable del lote, comprimida y sin marca, a Gemini. Puede consumir cuota y generar cargos. Evitá documentos y datos de clientes. Revisá el modelo y las especificaciones sugeridas antes de guardar. La lectura no realiza búsquedas en Google Lens.
- Los cambios masivos de envío afectan al proveedor. La selección por lotes funciona al filtrar por productos propios. La oferta se edita en productos propios.
