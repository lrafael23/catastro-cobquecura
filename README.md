# Catastro Cobquecura

Catastro de propiedades en venta en Cobquecura, Chile, y alrededores.

## Estructura

- `site/`: sitio estático para visualizar propiedades.
- `properties/`: carpeta por propiedad con su ficha y foto principal.
- `catalogo.json`: catálogo consolidado.
- `catalogo_enriquecido.json`: catálogo con geocodificación y distancias.

## Publicación local

Para servir el sitio localmente:

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory site
```

Luego abre `http://127.0.0.1:4173`.

## Notas

- Las capturas intermedias y artefactos temporales se excluyen del control de versiones.
- El sitio está preparado para despliegue estático en Vercel.
