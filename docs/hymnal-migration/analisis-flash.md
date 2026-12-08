# Análisis Técnico del Himnario Flash (`d:\HIMNARIO`)

## 1. Resumen ejecutivo y hallazgos clave

El himnario original ubicado en `d:\HIMNARIO` **no está compuesto por 614 archivos `.swf` individuales**, sino que es una aplicación de escritorio **Adobe AIR 2.6** (compilada con **Adobe Flex 4 / Spark** el `2011-10-19`) articulada en torno a **un único binario SWF maestro** ([Himnario.swf](file:///d:/HIMNARIO/Himnario.swf)) que actúa como reproductor y carga de forma externa todas las diapositivas (`.jpg`) y pistas de audio (`.mp3`) desde el sistema de archivos local.

Hallazgos principales verificados mediante inspección directa del disco y desensamblado de bytecode AVM2 (`DoABC2`):

1. **Un solo `.swf` maestro**: `Himnario.swf` (`4.14 MB`, versión SWF 11, compresión `CWS`, escenario `500x375 px`, **`24.0 FPS`**, **`FrameCount = 2`**). Su copia en [Himnario.app/Contents/Resources/Himnario.swf](file:///d:/HIMNARIO/Himnario.app/Contents/Resources/Himnario.swf) es idéntica byte a byte (`SHA-256: e3d671ada156fd4aefcd6f2b78e2ee30ac58aed8ab374ecb55ed779fe171568e`).
2. **Diapositivas ya exportadas como JPEG**: La carpeta `Letra/` contiene **614 subcarpetas** (`001` a `614`) con **4,876 archivos `.jpg`** (`415.89 MB`), de los cuales **4,873** son diapositivas válidas numeradas `01.jpg`..`NN.jpg` (resolución `1024x768`, excepto 2 imágenes `1067x800`).
3. **Audio 100 % externo en MP3**: `Himnario.swf` **no contiene ningún tag de audio** (`DefineSound`, `SoundStreamHead*`, `SoundStreamBlock`). Todo el audio reside en `MUSICA/cantado/` (**623 `.mp3`**, `1,859.10 MB`, CBR 160 kbps) y `MUSICA/instrumental/` (**622 `.mp3`**, `1,484.71 MB`, CBR 128 kbps).
4. **Base de datos y tiempos de sincronización embebidos en ActionScript 3**: Dentro del tag `DoABC2` de `Himnario.swf` (método `_Himnario_XMLList1_i`, string pool `[11466]`, `171,335 bytes`) está compilado un `XMLList` con los **614 himnos** (`<titulo>`, `<numero>`, `<mp3>`, `<tiempos>`, `<color>`).
5. **Formato real de sincronización (`MM:SS:CC`, no frames de línea de tiempo)**: Las transiciones de estrofa **no ocurren por keyframes ni `ShowFrame` del SWF**, sino por un `Timer(1)` en ActionScript 3 que compara `SoundChannel.position` (milisegundos) contra las marcas `<tiempos>` en formato **`MM:SS:CC`** (minutos, segundos y **centisegundos**). La conversión exacta a milisegundos es independiente de los 24 FPS del SWF:
   $$\text{ms} = ((MM \times 60 + SS) \times 100 + CC) \times 10$$
6. **Anomalías críticas detectadas en los datos originales**: 3 himnos tienen el campo `<mp3>` roto en el XML embebido (`217`, `275`, `570`; el `217` incluso incrustó sus timestamps dentro de `<mp3>`), el himno `312` contiene 3 imágenes residuales `*_mal.jpg`, el `614` (`Amenes`) tiene 7 audios distintos (`Amenes` + `B..G`) pero solo 1 timestamp, y existen 5 archivos MP3 duplicados con errores tipográficos en `MUSICA/`.

---

## 2. Estructura de archivos y carpetas de `d:\HIMNARIO`

Inventario completo obtenido en modo solo lectura: **6,165 archivos** totales que ocupan **3,808.69 MB** (`~3.72 GB`).

### 2.1 Resumen por carpeta y tipo de archivo

| Ruta relativa | Archivos | Tamaño total | Rango típico por archivo | Contenido y convención de nombres |
|---|---:|---:|---|---|
| `.` (raíz) | 10 | 4.71 MB | 0 B – 4.14 MB | Lanzador AIR Windows (`himnario.exe`), SWF maestro (`Himnario.swf`), `Leeme.txt`, `autorun.inf`, `himnario.rar`, iconos |
| `Letra/` (614 subcarpetas) | 4,876 | 415.89 MB | 63 KB – 111 KB (máx. 365 KB en #612) | Diapositivas JPEG: `Letra/<NNN - Titulo sin acentos>/<01..NN>.jpg` |
| `MUSICA/cantado/` | 623 | 1,859.10 MB | 230.9 KB – 6.89 MB | MP3 cantados: `<NNN - Titulo sin acentos>.mp3` (+ 6 variantes de `614 -  Amenes B..G.mp3` y 3 duplicados huérfanos) |
| `MUSICA/instrumental/` | 622 | 1,484.71 MB | 184.7 KB – 5.51 MB | MP3 instrumentales: `<NNN - Titulo sin acentos>.mp3` (+ 6 variantes de `614 - Amenes B..G.mp3` y 2 duplicados huérfanos) |
| `Himnario.app/` | 21 | 7.07 MB | 8 B – 4.14 MB | Bundle macOS de Adobe AIR (`Contents/MacOS/Himnario`, `Contents/Resources/Himnario.swf`, `fondo.jpg`, `META-INF`, `icono`) |
| `META-INF/` | 3 | 0.02 MB | 32 B – 9.36 KB | Descriptor AIR 2.6 ([application.xml](file:///d:/HIMNARIO/META-INF/AIR/application.xml)), `hash`, `signatures.xml` |
| `plugins/` | 2 | 37.02 MB | 14.46 MB / 22.56 MB | Instaladores redistribuibles `AdobeAIRInstaller.exe` (Windows) y `AdobeAIR.dmg` (macOS) |
| `icono/` | 8 | 0.17 MB | 1 KB – 76 KB | Íconos PNG (`himnario_16.png`..`128.png`) y `Thumbs.db` |

### 2.2 Archivos clave de configuración y empaquetado

- [META-INF/AIR/application.xml](file:///d:/HIMNARIO/META-INF/AIR/application.xml): Declara `<id>Himnario</id>`, `<content>Himnario.swf</content>`, `<systemChrome>none</systemChrome>`, `<transparent>true</transparent>`, tamaño inicial `1024x768`, namespace `http://ns.adobe.com/air/application/2.6`.
- [Leeme.txt](file:///d:/HIMNARIO/Leeme.txt): Indica resolución óptima `1024 x 768` y dependencia de Adobe AIR.
- [autorun.inf](file:///d:/HIMNARIO/autorun.inf): `OPEN=Himnario.exe`.
- [Himnario-app.out.xml](file:///d:/HIMNARIO/Himnario-app.out.xml): Archivo vacío (`0` bytes).
- [himnario.rar](file:///d:/HIMNARIO/himnario.rar): Archivo RAR (`73,690` bytes) que contiene una copia comprimida de `himnario.exe`.
- [Himnario.app/Contents/Resources/fondo.jpg](file:///d:/HIMNARIO/Himnario.app/Contents/Resources/fondo.jpg): Imagen JPEG `1918x1440 px` incluida en el bundle macOS.

### 2.3 Distribución de archivos por extensión

- `.jpg`: `4,877` (`4,876` diapositivas en `Letra/` + `1` `fondo.jpg` en `Himnario.app`)
- `.mp3`: `1,245` (`623` en `MUSICA/cantado/` + `622` en `MUSICA/instrumental/`)
- `.png`: `14` | `.xml`: `6` | sin extensión: `6` | `.ico`: `4` | `.swf`: `2` | `.exe`: `2` | `.inf`: `2` | `.txt`, `.rar`, `.lnk`, `.plist`, `.icns`, `.db`, `.dmg`: `1` c/u.

### 2.4 Características de las diapositivas (`Letra/`) y audios (`MUSICA/`)

- **Diapositivas (`Letra/`)**:
  - Todas las **4,876 imágenes** son JPEG válidos y legibles.
  - Cantidad de diapositivas por himno: mínimo **2** (`020 - A Dios, el Padre celestial`), máximo **21** (`567 - Si en valles de peligros`).
  - La diapositiva `01.jpg` es siempre la portada (número, título del himno y cita bíblica, mostrada durante la introducción musical en `00:00:00`); `02.jpg..NN.jpg` corresponden a estrofas/coros con fondo fotográfico o de partitura y texto pre-renderizado en mapa de bits (incluye el logotipo `ACES` en la última diapositiva).
  - Resoluciones: **4,874** imágenes en **`1024x768`** (4:3) y solo **2** en **`1067x800`** (4:3): `344 - Entonad un himno/01.jpg` y `471 - Conduceme, Maestro/04.jpg`.
- **Audio (`MUSICA/`)**:
  - **`cantado` (`623` archivos)**: 100 % CBR (sin archivos VBR detectados), estéreo (`2` canales), `160 kbps`; `618` archivos a `48,000 Hz` y `5` a `44,100 Hz` (`049`, `085`, `086`, `162`, `330`).
  - **`instrumental` (`622` archivos)**: 100 % CBR, estéreo (`2` canales), `128 kbps`, `44,100 Hz`.

---

## 3. Análisis técnico de `Himnario.swf`

### 3.1 Cabecera SWF y mapa de tags

Inspección binaria real de [Himnario.swf](file:///d:/HIMNARIO/Himnario.swf):

- **Firma**: `CWS` (SWF comprimido con `zlib` a partir del byte 8).
- **Versión SWF**: `11`.
- **Tamaño**: `4,345,738 bytes` comprimido / `5,424,740 bytes` descomprimido.
- **Dimensiones del escenario (`RECT`)**: `0..500.0 x 0..375.0 px` (`500 x 375 px` nominales; en ejecución el código llama `maximize()` y `StageDisplayState.FULL_SCREEN_INTERACTIVE` en Windows).
- **FPS**: **`24.0`** (`0x1800` = `6144 / 256`).
- **FrameCount**: **`2`** (arquitectura estándar de preloader + aplicación de Adobe Flex 4).

Inventario completo de tags SWF leídos:

| Tag SWF (ID) | Cantidad | Detalle observado |
|---|---:|---|
| `FileAttributes` (69) | 1 | Atributos ActionScript 3 / red local |
| `Metadata` (77) | 1 | RDF `Adobe Flex 4 Application`, fecha `Oct 19, 2011` |
| `ScriptLimits` (65) | 1 | Límites de recursión/timeout de script |
| `SetBackgroundColor` (9) | 1 | Color de fondo del stage |
| `Unknown_41` (41) | 1 | `ProductInfo` (compilador Flex) |
| `FrameLabel` (43) | 2 | Frame 1: `_Himnario_mx_managers_SystemManager`; Frame 2: `Himnario` |
| `DoABC2` (82) | 2 | `frame1` (`56,464 B`, preloader Flex); `frame2` (`1,761,134 B`, app + datos) |
| `SymbolClass` (76) | 2 | Vinculación de clases Flex/Spark y assets embebidos (`1` + `76` símbolos) |
| `DefineBinaryData` (87) | 9 | Shaders Pixel Bender (`Luminosity`, `ColorDodge`, `Color`, `Hue`, `ColorBurn`, `Exclusion`, `SoftLight`, `Saturation`, `LuminosityMaskFilter`) |
| `DefineBitsLossless2` (36) | 61 | Todos en formato `5` (ARGB 32-bit con `zlib`): skins de ventana Win/Mac e íconos de UI (`play`, `pausa`, `prev`, `next`, `home`, `power`, `Himnario.png` 1024x768) |
| `DefineBitsJPEG2` (21) | 1 | `cid=58` (`fondook.jpg`, `2,460,958 bytes`, JPEG limpio con cabecera Exif `ffd8ffe1`) |
| `DefineShape` / `DefineShape3` | 6 | Geometrías vectoriales de skins Flex |
| `DefineSprite` (39) | 6 | Sprites auxiliares del framework Flex |
| `ShowFrame` (1) | 2 | Únicamente 2 frames totales |
| `ExportAssets` (56) / `End` (0) | 1 / 1 | Cierre estándar |
| Tags de sonido (`14,15,18,19,45,89`) | **0** | **No existe ningún audio embebido dentro del SWF** |

### 3.2 Estructura del ActionScript 3 (`DoABC2`, clase `Himnario`)

El desensamblado de la clase principal `Himnario` (`CLASS[27]`, extiende `spark.components.WindowedApplication`) revela exactamente cómo opera el reproductor:

1. **Carga de la lista de himnos (`_Himnario_XMLList1_i`, método `970`)**:
   - Compila directamente un literal XML de **171,335 bytes** (`strs[11466]`) con los **614 nodos `<himnos>`**.
   - Aunque declara un `HTTPService` (`listaHimnosXMLList`) apuntando a `ruta + "/sonmih.ace"` (método `954`, `WindowedApplicationCargado`) y ejecuta `.send()` en `pantallaInicio()` (método `955`), **el archivo `sonmih.ace` no existe en `d:\HIMNARIO`** y su callback `listaHimnosXMLList_resultHandler` (método `963`) está vacío (`returnvoid`). Toda la información operativa proviene del XML embebido.
2. **Resolución de rutas (`WindowedApplicationCargado`, método `954`)**:
   - Toma `ruta = File.applicationDirectory.nativePath` (en macOS recorta los últimos 3 segmentos para salir de `Himnario.app/Contents/Resources`).
   - Carga el audio desde `ruta + "/Musica/" + opcion + "/" + himnoactual.mp3 + ".mp3"` (`opcion` = `"Cantado"` o `"Instrumental"`).
   - Carga la diapositiva desde `ruta + "/Letra/" + himnoactual.mp3 + "/" + XX + ".jpg"`, donde `XX` se rellena con cero a la izquierda para índices `1..9`.
3. **Motor de sincronización y cálculo de tiempos (`tocarHimno`, `completeHandler`, `positionTimerHandler`)**:
   - En `tocarHimno()` (método `943`): divide `himnoactual.tiempos` por `"|"`. Cada elemento `"MM:SS:CC"` se divide por `":"` y se convierte a **centisegundos**:
     ```actionscript
     tiempo[i] = String((Number(arr[0]) * 60 + Number(arr[1])) * 100 + Number(arr[2]));
     ```
   - Carga `01.jpg` en `imagenPrincipal`, fija `conta = 1` y, cuando termina de cargar el MP3 (`completeHandler`, método `950`), inicia `positionTimer` y reproduce desde `Number(tiempo[conta]) * 10` (es decir, **centisegundos × 10 = milisegundos**).
   - En `WindowedApplicationCargado` se instancia `positionTimer = new Timer(1)` (solicitado a `1 ms`, limitado en runtime por el tick de Flash a ~24 Hz / `41.67 ms` o al reloj del SO).
   - En `positionTimerHandler()` (método `951`):
     ```actionscript
     var posCentisec:int = int(int(song.position.toFixed(0)) / 10);
     if (conta > 0 && Number(tiempo[conta]) > posCentisec) {
         conta--;
     }
     if (Number(tiempo[conta]) < posCentisec) {
         // avanza imagenPrincipal a (conta + 1).jpg y pre-carga la siguiente en imagenReserva
         conta++;
     }
     ```
   - **Nota sobre `controlKey` (método `956`)**: El autor dejó atajos internos de edición: la tecla `T` (`keyCode == 84`) añade `visualizador.text` al campo `tiempos.text` separado por `|` y `Ctrl+Alt+P` reproduce con los nuevos tiempos. Esto explica por qué casi todos los timestamps terminan en `:00` (marcados segundo a segundo durante la autoría), salvo el himno `150` que conserva centisegundos reales.

### 3.3 Ejemplos concretos verificados (Himno `001` y Himno `150`)

#### Himno 001 — `Cantad alegres al Señor`

- **XML embebido**:
  ```xml
  <himnos>
    <titulo>Cantad alegres al Señor</titulo>
    <numero>1</numero>
    <mp3>001 - Cantad alegres al Senor</mp3>
    <tiempos>00:00:00|00:24:00|01:02:00|01:38:00</tiempos>
    <color>0xffffff</color>
  </himnos>
  ```
- **Audio verificado con `ffprobe`**:
  - `MUSICA/cantado/001 - Cantad alegres al Senor.mp3`: MP3 CBR, `48,000 Hz`, `2 ch`, `160 kbps`, duración **`144.1695 s`** (`144,170 ms`).
  - `MUSICA/instrumental/001 - Cantad alegres al Senor.mp3`: MP3 CBR, `44,100 Hz`, `2 ch`, `128 kbps`, duración **`143.2816 s`** (`143,282 ms`).
- **Transiciones verificadas**:

| Diapositiva | Contenido visual verificado | Timestamp XML (`MM:SS:CC`) | Centisegundos internos | Milisegundos (`ms`) | Frame ref. (`24 FPS`) |
|---:|---|---|---:|---:|---:|
| `01.jpg` | Portada: `1 \| Cantad alegres al Señor` (`Salmo 100:1-5`) | `00:00:00` | `0` | `0` | `0` |
| `02.jpg` | Estrofa 1 (`Cantad alegres al Señor...`) | `00:24:00` | `2400` | `24000` | `576` |
| `03.jpg` | Estrofa 2 (`Con gratitud canción alzad...`) | `01:02:00` | `6200` | `62000` | `1488` |
| `04.jpg` | Estrofa 3 (`Su pueblo somos: salvará...` + logo ACES) | `01:38:00` | `9800` | `98000` | `2352` |

#### Himno 150 — `A Cristo doy mi canto` (prueba de centisegundos `CC != 00`)

- **XML embebido**: `<tiempos>00:00:00|00:17:00|00:34:81|00:52:00|01:10:32|01:27:00|01:45:60|02:04:00|02:23:36</tiempos>` (`<color>0x000000</color>`).
- Demuestra inequívocamente que el tercer campo es **centisegundos (`00..99`)** y **no frames a 24 FPS** (aparecen `:81`, `:32`, `:60`, `:36` -> `34,810 ms`, `70,320 ms`, `105,600 ms`, `143,360 ms`).

---

## 4. Herramientas CLI disponibles y comparativa de extracción

### 4.1 Inventario del entorno actual

Verificado en la máquina actual (Windows PowerShell):

| Herramienta | Estado | Ruta / Uso disponible |
|---|---|---|
| `python` (`Python 3.9`) | **Disponible** | `C:\Users\Sebas\AppData\Local\Programs\Python\Python39\python.exe` |
| `ffmpeg` / `ffprobe` | **Disponible** | `C:\Users\Sebas\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe` |
| `node` / `npm` | **Disponible** | `C:\nvm4w\nodejs\node.exe` |
| `java` | **Disponible** | `C:\Program Files (x86)\Common Files\Oracle\Java\javapath\java.exe` |
| `cargo` / `rustc` | **Disponible** | `C:\Users\Sebas\.cargo\bin\rustc.exe` |
| `ffdec` (JPEXS) | No instalado | Requeriría descarga manual (Java ya instalado) |
| `swftools` (`swfdump`/`swfextract`/`swfrender`) | No instalado | Abandonado hace >10 años; difícil instalación en Windows |
| `ruffle` / `magick` / `7z` | No instalado | No requeridos |

### 4.2 Comparativa y recomendación

| Criterio | Parser propio en Python 3 stdlib + `ffprobe` (**Recomendado**) | JPEXS Free Flash Decompiler (`ffdec`) | `swftools` (`swfdump`/`swfextract`) |
|---|---|---|---|
| **Instalación extra** | **Ninguna** (usa `python` y `ffprobe` ya presentes) | Descargar JAR/instalador externo | Compilación o binarios obsoletos |
| **Extracción del `XMLList` (614 himnos)** | Directa desde el string pool del tag `DoABC2` en `< 0.2 s` | Exporta AS3 completo pero requiere parsear código de Flex de ~1,800 archivos o regex sobre `.as` | No descompila AS3 (`DoABC2`) a fuentes legibles |
| **Extracción de imágenes del SWF** | Decodifica los 61 `DefineBitsLossless2` (`fmt=5` ARGB -> PNG) + 1 `DefineBitsJPEG2` (`fondook.jpg`) en stdlib pura | Excelente en modo GUI/CLI (`-export image`) | Frecuentemente falla en SWF 11 / Flex 4 (`DefineBitsLossless2` / `JPEG4`) |
| **Validación de `Letra/*.jpg` y `MUSICA/*.mp3`** | Integrada en el mismo script: repara casos `#217/#275/#570`, filtra `*_mal.jpg`, lee dimensiones JPEG y consulta duración exacta MP3 con `ffprobe` | No conoce el árbol externo `Letra/` ni `MUSICA/` | No aplica |
| **Reproducibilidad y CI/CD** | 100 % automatizable, determinista, un solo script | Dependencia externa de GUI/JAR | Frágil |

**Recomendación**: Utilizar un **script propio en Python 3 (stdlib pura) + `ffprobe` (opcional/disponible)** como herramienta principal de migración. JPEXS (`ffdec`) solo sería útil como apoyo visual puntual si se quisiera revisar los estilos MXML originales del skin Flex, no para la extracción de datos ni activos.

---

## 5. Propuesta de esquema JSON y ejemplo concreto

Se propone generar un archivo maestro `hymnal_manifest.json` (y/o archivos individuales `hymns/{paddedNumber}.json`) optimizado para consumo directo en React/TypeScript y SQLite local (Tauri v2):

### 5.1 Esquema propuesto (TypeScript / JSON)

```ts
export interface HymnalManifest {
  schemaVersion: "1.0.0";
  generatedAt: string;
  source: {
    swfFile: string;
    swfVersion: number;
    stageFps: number;
    stageSize: { width: number; height: number };
    totalHymns: number;
  };
  hymns: HymnEntry[];
}

export interface HymnEntry {
  number: number;           // 1..614
  paddedNumber: string;     // "001".."614"
  title: string;            // Título XML original
  slug: string;             // Nombre real de carpeta/archivo en disco
  themeColor: string;       // Hex "#rrggbb" (legibilidad del overlay)
  slideCount: number;
  syncStatus: "ok" | "repaired_from_mp3_tag" | "incomplete_timestamps";
  warnings: string[];
  audio: {
    sung: AudioTrackMeta | null;
    instrumental: AudioTrackMeta | null;
    variants?: Array<{
      label: string;
      sung: AudioTrackMeta | null;
      instrumental: AudioTrackMeta | null;
    }>;
  };
  slides: SlideCue[];
}

export interface AudioTrackMeta {
  file: string;             // Ruta relativa normalizada
  durationMs: number | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
}

export interface SlideCue {
  index: number;            // 1-based (coincide con 01.jpg)
  file: string;
  width: number | null;
  height: number | null;
  rawTimestamp: string | null; // "MM:SS:CC"
  startMs: number | null;
  endMs: number | null;        // startMs del siguiente slide o durationMs del audio sung
  durationMs: number | null;
  swfFrameAt24Fps: number | null; // Referencia informativa: round(startMs * 24 / 1000)
}
```

### 5.2 Ejemplo concreto generado para el Himno `001`

```json
{
  "number": 1,
  "paddedNumber": "001",
  "title": "Cantad alegres al Señor",
  "slug": "001 - Cantad alegres al Senor",
  "themeColor": "#ffffff",
  "slideCount": 4,
  "syncStatus": "ok",
  "warnings": [],
  "audio": {
    "sung": {
      "file": "MUSICA/cantado/001 - Cantad alegres al Senor.mp3",
      "durationMs": 144170,
      "bitrateKbps": 160,
      "sampleRateHz": 48000,
      "channels": 2
    },
    "instrumental": {
      "file": "MUSICA/instrumental/001 - Cantad alegres al Senor.mp3",
      "durationMs": 143282,
      "bitrateKbps": 128,
      "sampleRateHz": 44100,
      "channels": 2
    }
  },
  "slides": [
    {
      "index": 1,
      "file": "Letra/001 - Cantad alegres al Senor/01.jpg",
      "width": 1024,
      "height": 768,
      "rawTimestamp": "00:00:00",
      "startMs": 0,
      "endMs": 24000,
      "durationMs": 24000,
      "swfFrameAt24Fps": 0
    },
    {
      "index": 2,
      "file": "Letra/001 - Cantad alegres al Senor/02.jpg",
      "width": 1024,
      "height": 768,
      "rawTimestamp": "00:24:00",
      "startMs": 24000,
      "endMs": 62000,
      "durationMs": 38000,
      "swfFrameAt24Fps": 576
    },
    {
      "index": 3,
      "file": "Letra/001 - Cantad alegres al Senor/03.jpg",
      "width": 1024,
      "height": 768,
      "rawTimestamp": "01:02:00",
      "startMs": 62000,
      "endMs": 98000,
      "durationMs": 36000,
      "swfFrameAt24Fps": 1488
    },
    {
      "index": 4,
      "file": "Letra/001 - Cantad alegres al Senor/04.jpg",
      "width": 1024,
      "height": 768,
      "rawTimestamp": "01:38:00",
      "startMs": 98000,
      "endMs": 144170,
      "durationMs": 46170,
      "swfFrameAt24Fps": 2352
    }
  ]
}
```

*(Nota: en un test preliminar usando solo estimación CBR por tamaño de archivo sin `ffprobe`, `durationMs` reporta `144240 ms` frente a `144170 ms` exactos con `ffprobe` debido al padding LAME; por ello el script soporta `--use-ffprobe` para precisión exacta al milisegundo).*

---

## 6. Script reproducible de extracción y conversión

El siguiente script en Python 3 (sin dependencias de terceros; usa `ffprobe` si se pasa `--use-ffprobe`) lee `d:\HIMNARIO` en **estricto modo solo lectura** y escribe todo fuera de la carpeta original:

- Extrae las **62 imágenes embebidas** dentro de `Himnario.swf` (`61` PNG desde `DefineBitsLossless2` y `1` JPG desde `DefineBitsJPEG2`).
- Opcionalmente copia/exporta de forma limpia las **4,873 diapositivas válidas** de `Letra/` (ignorando `*_mal.jpg`).
- Parsea los **614 himnos** del `XMLList` embebido en `DoABC2`, normaliza tildes/corrupciones (`217`, `275`, `570`), convierte `MM:SS:CC` a milisegundos y genera `hymnal_manifest.json`.

```python
import argparse
from datetime import datetime, timezone
import json
import os
import re
import shutil
import struct
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
import zlib


def read_u30(buf, pos):
    val = 0
    shift = 0
    for _ in range(5):
        b = buf[pos]
        pos += 1
        val |= (b & 0x7F) << shift
        if not (b & 0x80):
            return val, pos
        shift += 7
    return val, pos


def read_s32(buf, pos):
    val, pos = read_u30(buf, pos)
    return (val - 0x100000000) if (val & 0x80000000) else val, pos


def parse_swf(swf_path):
    with open(swf_path, "rb") as f:
        raw = f.read()
    sig = raw[:3].decode("ascii")
    if sig not in ("FWS", "CWS"):
        raise ValueError(f"Unsupported SWF signature: {sig}")
    swf_version = raw[3]
    payload = zlib.decompress(raw[8:]) if sig == "CWS" else raw[8:]

    nbits = payload[0] >> 3
    rect_len = (5 + nbits * 4 + 7) // 8
    bits = "".join(f"{b:08b}" for b in payload[:rect_len])

    def sbits(s):
        v = int(s, 2)
        return v - (1 << len(s)) if s[0] == "1" else v

    xmin = sbits(bits[5 : 5 + nbits]) / 20.0
    xmax = sbits(bits[5 + nbits : 5 + 2 * nbits]) / 20.0
    ymin = sbits(bits[5 + 2 * nbits : 5 + 3 * nbits]) / 20.0
    ymax = sbits(bits[5 + 3 * nbits : 5 + 4 * nbits]) / 20.0

    pos = rect_len
    fps = struct.unpack("<H", payload[pos : pos + 2])[0] / 256.0
    frame_count = struct.unpack("<H", payload[pos + 2 : pos + 4])[0]
    pos += 4

    abc_blocks = []
    symbol_names = {}
    image_tags = []
    while pos < len(payload):
        th = struct.unpack("<H", payload[pos : pos + 2])[0]
        pos += 2
        tag_type = th >> 6
        tag_len = th & 0x3F
        if tag_len == 0x3F:
            tag_len = struct.unpack("<I", payload[pos : pos + 4])[0]
            pos += 4
        tag_data = payload[pos : pos + tag_len]
        pos += tag_len
        if tag_type == 82:
            abc_blocks.append(tag_data)
        elif tag_type == 76:
            cnt = struct.unpack("<H", tag_data[:2])[0]
            p = 2
            for _ in range(cnt):
                cid = struct.unpack("<H", tag_data[p : p + 2])[0]
                p += 2
                end = tag_data.index(0, p)
                symbol_names[cid] = tag_data[p:end].decode("utf-8", errors="replace")
                p = end + 1
        elif tag_type in (21, 36):
            image_tags.append((tag_type, tag_data))
        elif tag_type == 0:
            break

    return {
        "signature": sig,
        "swfVersion": swf_version,
        "stageSize": {"width": round(xmax - xmin), "height": round(ymax - ymin)},
        "fps": fps,
        "frameCount": frame_count,
        "abcBlocks": abc_blocks,
        "symbolNames": symbol_names,
        "imageTags": image_tags,
    }


def extract_embedded_xml(abc_blocks):
    for blk in abc_blocks:
        p = blk.index(0, 4) + 5
        int_cnt, p = read_u30(blk, p)
        for _ in range(max(0, int_cnt - 1)):
            _, p = read_s32(blk, p)
        uint_cnt, p = read_u30(blk, p)
        for _ in range(max(0, uint_cnt - 1)):
            _, p = read_u30(blk, p)
        dbl_cnt, p = read_u30(blk, p)
        p += max(0, dbl_cnt - 1) * 8
        str_cnt, p = read_u30(blk, p)
        for _ in range(max(0, str_cnt - 1)):
            slen, p = read_u30(blk, p)
            s = blk[p : p + slen].decode("utf-8", errors="replace")
            p += slen
            if "<himnos" in s and len(s) > 10000:
                return s
    raise RuntimeError("Embedded hymnal XML not found in DoABC2 tags")


def write_png_rgba(path, width, height, argb_bytes):
    # SWF DefineBitsLossless2 uses premultiplied ARGB; un-premultiply into straight RGBA PNG
    rows = []
    stride = width * 4
    for y in range(height):
        row = bytearray([0])
        base = y * stride
        for x in range(base, base + stride, 4):
            a, r, g, b = argb_bytes[x], argb_bytes[x + 1], argb_bytes[x + 2], argb_bytes[x + 3]
            if 0 < a < 255:
                r = min(255, round(r * 255 / a))
                g = min(255, round(g * 255 / a))
                b = min(255, round(b * 255 / a))
            row.extend((r, g, b, a))
        rows.append(bytes(row))
    raw_img = b"".join(rows)

    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw_img, 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def extract_swf_images(swf_info, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    count = 0
    for tag_type, payload in swf_info["imageTags"]:
        cid = struct.unpack("<H", payload[:2])[0]
        raw_sym = swf_info["symbolNames"].get(cid, f"char_{cid}")
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", raw_sym).strip("_") or f"char_{cid}"
        if tag_type == 21:
            img = payload[2:]
            if img.startswith(b"\xff\xd9\xff\xd8"):
                img = img[2:]
            with open(os.path.join(out_dir, f"{cid:03d}_{safe_name}.jpg"), "wb") as f:
                f.write(img)
            count += 1
        elif tag_type == 36 and payload[2] == 5:
            w, h = struct.unpack("<HH", payload[3:7])
            argb = zlib.decompress(payload[7:])
            write_png_rgba(os.path.join(out_dir, f"{cid:03d}_{safe_name}.png"), w, h, argb)
            count += 1
    return count


def parse_timestamp_ms(ts):
    parts = ts.strip().split(":")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return None
    mm, ss, cc = int(parts[0]), int(parts[1]), int(parts[2])
    return ((mm * 60 + ss) * 100 + cc) * 10


def ascii_fold(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


def jpeg_dimensions(path):
    with open(path, "rb") as f:
        b = f.read()
    i = 2
    while i + 4 < len(b):
        if b[i] != 0xFF:
            break
        marker = b[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5 : i + 9])
            return w, h
        if marker in (0xD9, 0xDA):
            break
        seg_len = struct.unpack(">H", b[i + 2 : i + 4])[0]
        i += 2 + seg_len
    return None, None


def probe_mp3(path, use_ffprobe=False):
    if use_ffprobe:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration,bit_rate:stream=sample_rate,channels",
                "-of",
                "json",
                path,
            ]
        )
        info = json.loads(out)
        st = info["streams"][0]
        br_raw = info["format"].get("bit_rate")
        return {
            "durationMs": round(float(info["format"]["duration"]) * 1000),
            "bitrateKbps": round(int(br_raw) / 1000) if br_raw else None,
            "sampleRateHz": int(st["sample_rate"]),
            "channels": int(st["channels"]),
        }

    sr_v1 = [44100, 48000, 32000, 0]
    br_v1_l3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
    fsize = os.path.getsize(path)
    with open(path, "rb") as f:
        b = f.read(65536)
    pos = 0
    if b[:3] == b"ID3":
        sz = ((b[6] & 0x7F) << 21) | ((b[7] & 0x7F) << 14) | ((b[8] & 0x7F) << 7) | (b[9] & 0x7F)
        pos = 10 + sz
        if pos >= len(b):
            with open(path, "rb") as f:
                f.seek(pos)
                b = f.read(16384)
            pos = 0
    while pos + 4 <= len(b):
        if b[pos] == 0xFF and (b[pos + 1] & 0xE0) == 0xE0:
            h = struct.unpack(">I", b[pos : pos + 4])[0]
            if ((h >> 19) & 3) == 3 and ((h >> 17) & 3) == 1:
                br = br_v1_l3[(h >> 12) & 0xF]
                sr = sr_v1[(h >> 10) & 3]
                if br and sr:
                    return {
                        "durationMs": round(((fsize - pos) * 8) / br),
                        "bitrateKbps": br,
                        "sampleRateHz": sr,
                        "channels": 2,
                    }
        pos += 1
    return {"durationMs": None, "bitrateKbps": None, "sampleRateHz": None, "channels": None}


def build_manifest(source_dir, out_dir, use_ffprobe=False, copy_slides=False, extract_swf_ui=False):
    swf_path = os.path.join(source_dir, "Himnario.swf")
    swf_info = parse_swf(swf_path)

    os.makedirs(out_dir, exist_ok=True)
    if extract_swf_ui:
        extract_swf_images(swf_info, os.path.join(out_dir, "swf_ui_assets"))

    xml_str = extract_embedded_xml(swf_info["abcBlocks"])
    hymns_xml = ET.fromstring(f"<root>{xml_str}</root>").findall("himnos")

    letra_root = os.path.join(source_dir, "Letra")
    cant_root = os.path.join(source_dir, "MUSICA", "cantado")
    inst_root = os.path.join(source_dir, "MUSICA", "instrumental")

    letra_map = {d.lower(): d for d in os.listdir(letra_root)}
    cant_map = {f.lower(): f for f in os.listdir(cant_root)}
    inst_map = {f.lower(): f for f in os.listdir(inst_root)}

    hymns_out = []
    for h in hymns_xml:
        num = int(h.findtext("numero"))
        raw_mp3 = h.findtext("mp3", "")
        raw_tiempos = h.findtext("tiempos", "")
        warnings = []
        sync_status = "ok"

        # Recover hymn 217 where timestamps were pasted into the <mp3> tag
        m217 = re.match(r"^(\d+)\s+([0-9:|]+)-\s*(.+)$", raw_mp3)
        if m217:
            slug_hint = f"{int(m217.group(1)):03d} - {m217.group(3)}"
            raw_tiempos = "00:00:00|" + "|".join(f"{t}:00" for t in m217.group(2).split("|"))
            sync_status = "repaired_from_mp3_tag"
            warnings.append("xml_mp3_contained_timestamps")
        else:
            slug_hint = raw_mp3

        cand_keys = [slug_hint.lower(), ascii_fold(slug_hint).lower()]
        ldir = next((letra_map[k] for k in cand_keys if k in letra_map), None)
        cf = next((cant_map[k + ".mp3"] for k in cand_keys if (k + ".mp3") in cant_map), None)
        inf = next((inst_map[k + ".mp3"] for k in cand_keys if (k + ".mp3") in inst_map), None)

        if ldir and ldir.lower() != slug_hint.lower():
            warnings.append("xml_mp3_accent_mismatch")

        slide_files = []
        if ldir:
            for fn in sorted(os.listdir(os.path.join(letra_root, ldir))):
                if re.fullmatch(r"\d{2}\.jpg", fn):
                    slide_files.append(fn)
                else:
                    warnings.append(f"ignored_non_slide:{fn}")

        ts_list = [x for x in raw_tiempos.split("|") if x]
        if len(ts_list) != len(slide_files):
            sync_status = "incomplete_timestamps"
            warnings.append(f"timestamp_count_mismatch:{len(ts_list)}_vs_{len(slide_files)}")

        sung_meta = (
            {"file": f"MUSICA/cantado/{cf}", **probe_mp3(os.path.join(cant_root, cf), use_ffprobe)}
            if cf
            else None
        )
        inst_meta = (
            {"file": f"MUSICA/instrumental/{inf}", **probe_mp3(os.path.join(inst_root, inf), use_ffprobe)}
            if inf
            else None
        )

        slides_json = []
        for idx, fn in enumerate(slide_files):
            src_img = os.path.join(letra_root, ldir, fn)
            w, ht = jpeg_dimensions(src_img)
            if copy_slides:
                dst_dir = os.path.join(out_dir, "slides", f"{num:03d}")
                os.makedirs(dst_dir, exist_ok=True)
                shutil.copy2(src_img, os.path.join(dst_dir, fn))
            raw_ts = ts_list[idx] if idx < len(ts_list) else None
            ms = parse_timestamp_ms(raw_ts) if raw_ts else None
            slides_json.append(
                {
                    "index": idx + 1,
                    "file": f"Letra/{ldir}/{fn}",
                    "width": w,
                    "height": ht,
                    "rawTimestamp": raw_ts,
                    "startMs": ms,
                    "endMs": None,
                    "durationMs": None,
                    "swfFrameAt24Fps": round(ms * swf_info["fps"] / 1000) if ms is not None else None,
                }
            )

        for idx, slide in enumerate(slides_json):
            if slide["startMs"] is not None:
                if idx + 1 < len(slides_json) and slides_json[idx + 1]["startMs"] is not None:
                    end_ms = slides_json[idx + 1]["startMs"]
                elif len(ts_list) == len(slide_files) and sung_meta:
                    end_ms = sung_meta["durationMs"]
                else:
                    end_ms = None
                slide["endMs"] = end_ms
                slide["durationMs"] = (end_ms - slide["startMs"]) if end_ms is not None else None

        audio_block = {"sung": sung_meta, "instrumental": inst_meta}
        if num == 614:
            variants = []
            for letter in ("B", "C", "D", "E", "F", "G"):
                v_cant = cant_map.get(f"614 -  amenes {letter.lower()}.mp3")
                v_inst = inst_map.get(f"614 - amenes {letter.lower()}.mp3")
                variants.append(
                    {
                        "label": f"Amenes {letter}",
                        "sung": {"file": f"MUSICA/cantado/{v_cant}", **probe_mp3(os.path.join(cant_root, v_cant), use_ffprobe)} if v_cant else None,
                        "instrumental": {"file": f"MUSICA/instrumental/{v_inst}", **probe_mp3(os.path.join(inst_root, v_inst), use_ffprobe)} if v_inst else None,
                    }
                )
            audio_block["variants"] = variants

        hymns_out.append(
            {
                "number": num,
                "paddedNumber": f"{num:03d}",
                "title": h.findtext("titulo", ""),
                "slug": ldir or slug_hint,
                "themeColor": "#" + h.findtext("color", "0xffffff").replace("0x", ""),
                "slideCount": len(slides_json),
                "syncStatus": sync_status,
                "warnings": warnings,
                "audio": audio_block,
                "slides": slides_json,
            }
        )

    manifest = {
        "schemaVersion": "1.0.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": {
            "swfFile": "Himnario.swf",
            "swfVersion": swf_info["swfVersion"],
            "stageFps": swf_info["fps"],
            "stageSize": swf_info["stageSize"],
            "totalHymns": len(hymns_out),
        },
        "hymns": hymns_out,
    }

    out_json = os.path.join(out_dir, "hymnal_manifest.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    return out_json


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Extract Flash hymnal metadata, images, and ms timings.")
    parser.add_argument("--source", default=r"d:\HIMNARIO")
    parser.add_argument("--out", required=True)
    parser.add_argument("--use-ffprobe", action="store_true")
    parser.add_argument("--copy-slides", action="store_true")
    parser.add_argument("--extract-swf-ui", action="store_true")
    args = parser.parse_args()
    out_file = build_manifest(
        args.source,
        args.out,
        use_ffprobe=args.use_ffprobe,
        copy_slides=args.copy_slides,
        extract_swf_ui=args.extract_swf_ui,
    )
    print(f"Generated: {out_file}")
```

---

## 7. Riesgos, casos borde y próximos pasos recomendados

### 7.1 Casos borde reales identificados en el corpus

| Caso / Himno | Anomalía observada | Impacto / Mitigación requerida |
|---|---|---|
| **#217 (`Bienvenida da Jesús`)** | XML tiene `<mp3>217 00:21\|00:38\|01:03\|01:21\|01:45\|02:04- Bienvenida da Jesus</mp3>` y `<tiempos>00:00:00\|:00</tiempos>` (roto en la app Flash original). En disco sí existen los 7 JPG y los MP3. | Recuperar los 6 timestamps desde `<mp3>` anteponiendo `00:00:00` (`syncStatus: "repaired_from_mp3_tag"`). |
| **#275 (`Humilde oracion`) y #570 (`Voluntario del Senor`)** | XML usa tildes/eñe (`oración`, `Señor`) mientras las carpetas/MP3 en disco usan ASCII (`oracion`, `Senor`). | Normalizar con *ASCII folding* (`NFKD`) al emparejar rutas; en Windows pasa desapercibido solo si coincide ASCII, en Linux/macOS fallaría sin folding. |
| **#312 (`Dia grande viene`)** | La carpeta contiene 16 JPG porque quedaron 3 archivos basura de edición (`04_mal.jpg`, `08_mal.jpg`, `12_mal.jpg`). | Filtrar estrictamente con regex `^\d{2}\.jpg$` para obtener exactamente las 13 diapositivas que corresponden a los 13 timestamps. |
| **#614 (`Amenes`)** | 3 diapositivas (`01.jpg` portada Salmo 72:19, `02.jpg` Amén cuádruple, `03.jpg` Amén triple), pero 7 MP3 por carpeta (`Amenes` + `B..G`) y solo `00:00:00` en `<tiempos>`. Además `cantado` usa doble espacio (`614 -  Amenes B.mp3`) e `instrumental` espacio simple (`614 - Amenes B.mp3`). | Tratar los 6 Amenes B..G como variantes seleccionables en `audio.variants` o dividir el 614 en entradas separadas en el reproductor nuevo; no automatizar avance por tiempo salvo asignación manual. |
| **Duplicados huérfanos en `MUSICA/`** | `cantado`: `457 - ...Salvado.mp3`, `509 - Firmes Fuerte.mp3`, `518 - ...voluntarios.mp3`. `instrumental`: `036 - ...oracinn.mp3`, `402 - Oh salvo...mp3`. | Ignorar al cruzar contra el `<mp3>` normalizado de los 614 himnos (evita importar audios duplicados en la librería). |
| **Desfase `cantado` vs `instrumental`** | Existe un único array `<tiempos>` para ambas pistas. La diferencia máxima de duración encontrada es **`2.42 s`** (#091 `¿Qué niño es este?`), `2.08 s` (#425), `2.04 s` (#245) y `2.01 s` (#202). Ningún timestamp supera la duración de ninguna pista. | Aceptable para la mayoría de himnos; conviene validar auditivamente los top ~10 himnos con >1 s de diferencia o permitir ajuste de offset en pista instrumental si se desea precisión perfecta. |
| **#150 (`A Cristo doy mi canto`)** | Único himno con centisegundos distintos de cero (`00:34:81`, `01:10:32`, `01:45:60`, `02:23:36`). | No truncar el campo `CC` ni asumir `:00`; usar siempre el cálculo completo en ms. |
| **#344 y #471 (`1067x800`)** | 2 diapositivas (`344/01.jpg` y `471/04.jpg`) tienen `1067x800 px` en vez de `1024x768 px`. | Mantienen relación 4:3; renderizar con `object-contain` para que escale sin recortes ni distorsión. |
| **Quirk de `<` en Flash** | En ActionScript, `positionTimerHandler` dispara transición con `<` estricto (`tiempo[conta] < posCentisec`), causando ~10–40 ms de retraso sistemático y retroceso lento al hacer *seek* hacia atrás. | En el nuevo reproductor usar búsqueda binaria / `findLastIndex(s => currentMs >= s.startMs)` con condición `>=` para *scrubbing* instantáneo. |
| **Colores de contraste (`<color>`)** | 462 himnos usan `0xffffff`, 105 `0x000000`, 27 `0xff0000`, 20 `0x572004`. | Usar `themeColor` solo para overlays sobre la diapositiva original (el texto de la letra ya está quemado dentro de cada `.jpg`). |
| **Typos menores en `<titulo>`** | Detectados en XML: #31 `¡Oh, Senor! al orar`, #113 `Amor que no me dejaáas`, #275 `Humilde oracion`, #570 `Voluntario del Senor`. | Mantener índice de búsqueda insensible a tildes y realizar limpieza editorial opcional en el JSON destino. |

### 7.2 Próximos pasos recomendados para la migración masiva

1. **Ejecutar el script extractor** con `--use-ffprobe` apuntando a una carpeta de salida de migración (p. ej. fuera de `d:\HIMNARIO`) para generar el `hymnal_manifest.json` completo de los 614 himnos con duraciones exactas de audio.
2. **Decidir estrategia de distribución de medios**:
   - *Opción A (fidelidad total, ~3.7 GB)*: Empaquetar o referenciar localmente las 4,873 imágenes `.jpg` (re-codificables a WebP manteniendo 4:3 para ahorrar ~40–60 % de espacio) + los 1,228 MP3 válidos (o conversión a Ogg Opus / AAC si se busca reducir tamaño, aunque MP3 nativo es universal en WebView2/WebKit/GStreamer de Tauri v2).
   - *Opción B (letras nativas + karaoke futuro)*: Además de conservar los JPEG originales, ejecutar OCR por lotes sobre `Letra/*.jpg` para extraer el texto editable de cada estrofa manteniendo exactamente los mismos `startMs` del manifiesto.
3. **Resolver manualmente el himno `614` (`Amenes`)** definiendo en el nuevo catálogo cómo presentar sus 6 variantes (`B..G`) junto a las 3 diapositivas de `Letra/614 - Amenes/`.
4. **Verificar por muestreo los 4 himnos con mayor diferencia entre `cantado` e `instrumental`** (`091`, `425`, `245`, `202`) y el himno recuperado `217`.
