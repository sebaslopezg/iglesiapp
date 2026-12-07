# Guía de Actualizaciones con GitHub (Tauri Updater)

IglesiApp utiliza `tauri-plugin-updater` para descargar e instalar actualizaciones firmadas directamente desde un repositorio público de GitHub dedicado a Releases.

## 1. Crear el repositorio de actualizaciones en GitHub
1. Crea un repositorio **público** en GitHub dedicado a las actualizaciones, por ejemplo: `tu-usuario/iglesiapp-updates`.
2. Conecta tu repositorio local de código con tu cuenta de GitHub:
   ```bash
   git remote add origin https://github.com/tu-usuario/iglesiapp.git
   git branch -M main
   git push -u origin main
   ```

## 2. Generar las claves de firma (obligatorio para Tauri Updater)
Ejecuta en la terminal dentro del proyecto:
```bash
npx tauri signer generate -w ~/.tauri/iglesiapp.key
```
Esto genera dos archivos:
- `~/.tauri/iglesiapp.key` (clave privada — **nunca la subas a Git**).
- `~/.tauri/iglesiapp.key.pub` (clave pública).

## 3. Configurar la app con tu clave pública y tu repo de actualizaciones
En `src-tauri/tauri.conf.json`, reemplaza:
- `REPLACE_WITH_YOUR_TAURI_PUBLIC_KEY` por el contenido completo de `~/.tauri/iglesiapp.key.pub`.
- `YOUR_GITHUB_USER/YOUR_UPDATES_REPO` por tu usuario y repo de actualizaciones (ej. `tu-usuario/iglesiapp-updates`).

En `.github/workflows/release.yml`, reemplaza también `owner` y `repo` con los mismos valores.

## 4. Configurar los Secrets en GitHub
En tu repositorio de código (`iglesiapp`) ve a **Settings → Secrets and variables → Actions** y crea:
1. `TAURI_SIGNING_PRIVATE_KEY`: pega el contenido de `~/.tauri/iglesiapp.key`.
2. `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: la contraseña que elegiste al generar la clave (o déjalo vacío si no pusiste contraseña).
3. `UPDATES_REPO_TOKEN`: un Personal Access Token (PAT) de GitHub con permiso `Contents: Read and write` sobre tu repo `iglesiapp-updates`.

## 5. Publicar una nueva actualización
1. Sube la versión en `package.json`, `src-tauri/Cargo.toml` y `src-tauri/tauri.conf.json` (por ejemplo de `0.1.0` a `0.2.0`).
2. Crea el commit y el tag:
   ```bash
   git add .
   git commit -m "Release v0.2.0"
   git tag v0.2.0
   git push origin main --tags
   ```
3. GitHub Actions compilará el instalador de Windows, generará el archivo `latest.json` firmado y publicará el Release automáticamente en `tu-usuario/iglesiapp-updates`.
4. En el computador de la iglesia, basta con hacer clic en el botón de **Actualizaciones** en la barra superior de la app.
