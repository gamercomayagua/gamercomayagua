# Panel privado Gamer Comayagua

Este código es para crear una **segunda aplicación web de Google Apps Script**, independiente del conector público.

**No publiques estos archivos como una página GitHub Pages**; GitHub es público y NO proporciona privacidad por esconder una URL. El panel debe ejecutarse en Apps Script con autorización de Google.

## Instalación
1. Abre https://script.google.com/home/projects/create con la cuenta **rguerrero9303922@educatrachos.hn**, propietaria de Google Sheets.
2. Crea un proyecto nuevo: **Gamer Comayagua — Panel Privado**.
3. Sustituye Código.gs por el contenido de **Codigo.gs** de esta carpeta.
4. Agregá [MarcaDeAgua.gs](../apps-script/MarcaDeAgua.gs) como secuencia de comandos y creá un HTML llamado **Panel** con el contenido de **Panel.html**.
5. Guarda. Implementar > Nueva implementación > Aplicación web.
6. **Ejecutar como: Yo**. **Quién tiene acceso: Solo yo**. No selecciones "Cualquier persona".
7. Autoriza el acceso a Google Sheets con la cuenta propietaria. Abre el URL /exec que genere la instalación.
8. Si aparece "Acceso restringido" incluso con la cuenta correcta, la identidad no pudo verificarse con Session.getActiveUser(); el panel bloquea el acceso por seguridad. No desactives la verificación ni lo publiques a todo el mundo.

## Funciones
- Aumento automático configurable, con reducción en puntos porcentuales. Datos persistentes en **Control Tienda!B2:B4**.
- Precio manual y estado de cada producto en Catalogo!T / V / W.
- Activar/desactivar envío gratis para cada producto o para todos (la opción global solicita confirmación).
- Búsqueda de productos por texto, código, SKU y modelo; diseño táctil para móvil.
- El precio final público se calcula en Catalogo!U por fórmula; la página de clientes lee esta columna.

## Activar la marca de agua en las implementaciones existentes

1. En el proyecto **Panel privado**, agregá un archivo de secuencia de comandos llamado `MarcaDeAgua` con el contenido de [MarcaDeAgua.gs](../apps-script/MarcaDeAgua.gs). Actualizá [Codigo.gs](Codigo.gs) y [Panel.html](Panel.html). En **Implementar → Administrar implementaciones → Editar**, elegí **Nueva versión** y conservá el acceso **Solo yo**.
2. En el proyecto **Conector público**, agregá el mismo archivo `MarcaDeAgua` y actualizá [CatalogoPublico.gs](../apps-script/CatalogoPublico.gs). Editá la implementación existente con **Nueva versión** para conservar la URL `/exec` configurada en GitHub Pages.
3. Si los proyectos activos tienen otras funciones que no aparecen en GitHub, conservá esas funciones. En el panel incorporá `gcGetWatermarkSettings` y `gcSaveWatermarkSettings`. En el conector, para la primera página del catálogo, incorporá `gcPublicWatermark_(ss)` como `result.store.watermark`, conservando las demás propiedades de `result.store`.
4. Abrí **Administrar tienda → Marca de agua**. Escribí texto, subí una foto PNG, JPG o WebP, o usá ambas opciones. Para usar una URL externa, debe ser un enlace HTTPS directo que permita cargar la imagen desde otros sitios, incluidas las exportaciones. Guardá y recargá la tienda.

El primer guardado crea **Marca de agua web** en la hoja actual. También podés editar los valores de la columna B. En **Opacidad**, `0,04` equivale a `4 %`. Podés usar `NO` o una casilla desmarcada para desactivar la marca. El conector envía solo los datos necesarios para mostrarla. La imagen de la marca se muestra en la tienda pública.

## Seguridad
Cada acción de lectura y escritura requiere Session.getActiveUser() igual al email propietario. Además la aplicación web debe estar desplegada SOLO YO. El acceso público al repositorio NO da acceso a las operaciones de edición: Google ejecuta las comprobaciones en el servidor.

La tienda y su catálogo público permanecen en el proyecto separado del Apps Script de lectura. NO agregues funciones de administración al código de ese proyecto.

## Precauciones
- Cambiar aumento o reducción aplica a TODOS los productos sin precio manual.
- Un precio manual tiene prioridad sobre el porcentaje.
- "Envío gratis para TODOS" reemplaza las marcas individuales y se confirma antes de escribir.
- Las modificaciones se sincronizan con la tienda cuando la página de clientes consulta el servidor público.
