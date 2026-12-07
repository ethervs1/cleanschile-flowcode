# Mirror estático del mockup de Flowcode

Copia estática de https://cleans-chile-detailing-car-bccc60.flowcode-ai.cl/ (mockup en WordPress de otra opción de UI para Cleanschile), descargada el 2026-11-30.

## Carpetas
- `download/`: descarga cruda con `wget`, sin modificar.
- `site/`: versión estática lista para servir (89 páginas). **Esta es la que se usa.**
- `tools/build_static.py`: convierte `download/` en `site/`.
- `tools/static-forms.js`: reemplaza el envío de los formularios por WhatsApp.
- `raw/`: archivos de inspección (sitemap, lista de URLs, JS del tema).

## Qué se cambió respecto al original (WordPress)
- **Links:** todos pasan a rutas relativas (funciona en local y en una subcarpeta de GitHub Pages). Se quitaron los `?ver=` de los archivos.
- **Formularios:** los tres (cotización del tema, WPForms en /contacto y Forminator en /cotizar) ya no se envían a WordPress. Arman el mensaje y abren WhatsApp al +56 9 5209 5222. Las fotos adjuntas no se pueden mandar por link de WhatsApp: el mensaje le pide al cliente enviarlas por el chat.
- **Llamadas a WordPress:** se bloquean las que hacían los plugins a `admin-ajax.php`.
- **Se quitaron:** los captchas, el decodificador de emails de Cloudflare (los emails quedaron escritos en el HTML), el cargador de emojis y los links a feeds, wp-json y xmlrpc.
- **SEO:** todas las páginas llevan `noindex`, para que el mockup no compita en Google con el sitio principal.

## Lo que no funciona (era backend de WordPress)
- No queda registro de las solicitudes de cotización: solo llegan por WhatsApp.
- Comentarios del blog, búsqueda y aviso de cookies (Complianz) dinámico.

## Probar
```bash
cd site && python3 -m http.server 8000
# abrir http://localhost:8000
```

## Regenerar
```bash
python3 -I tools/build_static.py download site
```
