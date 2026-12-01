# Rekatan v3.0.0 — Edición Multiplataforma (Móvil, Tablet y Escritorio) e Interfaz Artesanal Renovada

> **Versión:** `v3.0.0`  
> **Fecha:** 1 de diciembre de 2026  
> **Versión Web / PWA:** [rekatan.onrender.com](https://rekatan.onrender.com)  
> **Pruebas verificadas:** 282/282 tests (`vitest run`) y build de producción (`tsc -b && vite build`)

---

## 📦 Descargas de Escritorio y Web

| Plataforma | Paquete | Archivo |
| :--- | :--- | :--- |
| **macOS (Apple Silicon M1/M2/M3/M4)** | Instalador DMG | `Catan Tabletop-3.0.0-arm64.dmg` |
| **macOS (Apple Silicon M1/M2/M3/M4)** | Aplicación comprimida (ZIP) | `Catan Tabletop-3.0.0-arm64-mac.zip` |
| **Windows (x64)** | Instalador estándar (NSIS) | `Catan Tabletop Setup 3.0.0.exe` |
| **Windows (x64)** | Ejecutable Portable | `Catan Tabletop 3.0.0.exe` |
| **iOS / iPadOS / Android / Web** | Aplicación Web Progresiva (PWA) | [rekatan.onrender.com](https://rekatan.onrender.com) |

> **Nota de instalación en escritorio:**
> - **Windows:** Si SmartScreen muestra una advertencia de editor desconocido, pulsa *Más información* → *Ejecutar de todas formas*.
> - **macOS:** Si macOS bloquea la apertura por no contar con notarización comercial, ve a *Ajustes del Sistema > Privacidad y Seguridad* → *Abrir de todos modos*, o ejecuta:
>   ```bash
>   xattr -cr "/Applications/Catan Tabletop.app"
>   ```

---

## ✨ Novedades Principales en v3.0.0

### 📱 Adaptación Multiplataforma Integral (Móvil, Tablet, Escritorio y PWA)
Salto de arquitectura completa para jugar con la misma comodidad en **ordenadores, tablets y teléfonos móviles** de cualquier resolución y orientación, manteniendo intacta la experiencia de escritorio:
- **Interfaz móvil sin scroll vertical en portada y sala:** Pantalla inicial compacta en una sola vista (logo, nombre, emblema, color y crear/unirse a sala) y sala de espera rediseñada en **4 pestañas táctiles** (*Sala*, *Expansión*, *Escenario* y *Reglas/Mapa*) sin desplazamientos innecesarios.
- **HUD flotante limpio en partida móvil:** Eliminación de barras pesadas y líneas redundantes para maximizar la visibilidad del tablero; cartas de recursos flotantes, temporizador visual en esquina superior izquierda, selector desplegable de **Jugadores** con scroll propio y soporte completo de `safe-area-inset` para el *notch* e isla dinámica en iPhone.
- **Menú táctil «Acciones» y cajones laterales:** Botón inferior izquierdo desplegable hacia arriba con botones simétricos de tamaño uniforme y apertura lateral hacia la derecha para *Construir*, *Caballeros*, *Escenario* y *Flota*, cerrándose automáticamente al pasar a colocar piezas sobre el mapa.
- **Avisos discretos y dados opacos en móvil:** Sustitución de los avisos grandes de cosecha por una **micro-píldora discreta** bajo el reloj que no bloquea el mapa, y ventana central de dados **100 % opaca** dimensionada para pantallas pequeñas.
- **Gestos táctiles y PWA instalable:** Zoom con pellizco (*pinch-to-zoom*), arrastre fluido sin conflicto con *pull-to-refresh* (`touch-action`), abanico de mano táctil sin dependencia de *hover* y manifiesto **PWA** listo para añadir a la pantalla de inicio en iOS, iPadOS y Android.

### 🎨 Rediseño Visual Artesanal y Limpieza de Interfaz (`unslop-ui`)
Revisión estética y editorial de punta a punta en los **13 componentes principales** (portada, sala, HUD, modales, overlays y las 4 expansiones):
- **Paleta cálida de tablero de mesa:** Superficies sólidas en madera de **nogal oscuro** (`#110c08`–`#261c14`), acentos en **latón envejecido** (`#c89b3c`), **azul marítimo** (`#245c7a`), esmeralda y carmesí, eliminando gradientes neón/multicolor, orbes difuminados (`blur-3xl`) y resplandores artificiales.
- **Rigor geométrico y tipográfico:** Radios concéntricos (`rounded-2xl` → `rounded-xl` → `rounded-lg`), bordes limpios de `1px`, corrección de escalas de espaciado, jerarquía de pesos equilibrada (`font-semibold` / `font-bold` con cifras `tabular-nums`) y transiciones precisas de `150–160 ms easeOut` sin rebotes ni escalados bruscos.
- **Textos naturales y directos:** Redacción unificada en español (*sentence case*), eliminando etiquetas redundantes, numeraciones decorativas, notas internas de reglamento/coordenadas y emojis superfluos en botones, respetando siempre los iconos SVG y el arte oficial escaneado del juego.

### ⚡ Rendimiento Inteligente y Optimización WebP
- **Conversión masiva a WebP:** Más de **160 cartas, losetas y avatares** optimizados en formato `.webp` de alta nitidez y bajo peso para acelerar la carga en conexiones móviles.
- **División de código (*code splitting*) y animaciones adaptativas:** Carga diferida de vistas y datos pesados, más detección automática de capacidades del dispositivo y `prefers-reduced-motion` para ajustar efectos visuales en equipos modestos (con selector manual en ajustes).

### 🛠️ Correcciones y Calidad (282 Tests)
- **Comercio con mercancías en Ciudades y Caballeros:** Las **3 mercancías** (*Papel*, *Tela* y *Moneda*) se muestran correctamente tanto en el banner de oferta activa como en el resumen de intercambios completados en todas las plataformas.
- **Avisos unificados:** Limpieza de iconos en alertas de degradación de ciudad a poblado y mejoras de accesibilidad (`<label>`, `htmlFor`, `aria-label`) manteniendo **cero selectores `<select>`** en toda la aplicación.
- **Suite de pruebas ampliada:** **282/282 tests** superados en `13` suites automatizadas con Vitest.
