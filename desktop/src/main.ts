import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';

// Desktop shell: runs the Express backend inside Electron's own Node runtime
// (bound to 127.0.0.1 on a random free port, serving the built frontend) and
// shows it in a window. All user data lives in the per-user Application
// Support folder; LaTeX comes from the TinyTeX copy bundled into the app's
// Resources (see desktop/scripts/prepare-tinytex.sh).

/** Resources bundled next to the app: `Contents/Resources` when packaged,
 * the repo checkout when run unpackaged during development. */
function resourcePath(...segments: string[]): string {
  return app.isPackaged ? join(process.resourcesPath, ...segments) : join(app.getAppPath(), '..', ...segments);
}

/** A startup failure with a message meant for the user (no stack trace). */
class StartupError extends Error {}

function configureEnvironment(): { frontendDir: string } {
  const dataDir = join(app.getPath('userData'), 'data');
  mkdirSync(dataDir, { recursive: true });
  process.env.CARTELLA_DATA_DIR = dataDir;

  if (!app.isPackaged) {
    // Unpackaged dev run: repo layouts and system LaTeX from PATH.
    process.env.CARTELLA_LAYOUTS_DIR = resourcePath('backend', 'layouts');
    return { frontendDir: resourcePath('frontend', 'dist') };
  }

  process.env.CARTELLA_LAYOUTS_DIR = resourcePath('layouts');

  // TeX Live names its binary folder by platform (on macOS currently
  // "universal-darwin"); TinyTeX ships exactly one, so take whatever is there.
  const texBinRoot = resourcePath('tinytex', 'bin');
  const platformDir = existsSync(texBinRoot) ? readdirSync(texBinRoot)[0] : undefined;
  if (!platformDir) {
    throw new StartupError(
      'This build of Cartella does not contain its LaTeX distribution (TinyTeX), so it cannot create PDFs.\n\n' +
        `Expected it under: ${texBinRoot}\n\n` +
        'If you built the app yourself, run desktop/scripts/prepare-tinytex.sh and build it again.',
    );
  }
  // Apps started from Finder get a minimal PATH; latexmk additionally needs
  // the system perl from /usr/bin on macOS/Linux (TeX Live for Windows
  // brings its own perl).
  const systemPath = process.env.PATH || (process.platform === 'win32' ? '' : '/usr/bin:/bin:/usr/sbin:/sbin');
  process.env.PATH = [join(texBinRoot, platformDir), systemPath].filter(Boolean).join(delimiter);

  return { frontendDir: resourcePath('frontend') };
}

/** Downloaded apps carry the quarantine flag on every file. Once the user
 * has allowed the app itself, clearing it from the bundled TeX binaries
 * avoids Gatekeeper prompts for pdflatex & co. Best effort: fails silently
 * when the app runs from a read-only location (e.g. straight from the DMG). */
function clearQuarantineOnTex(): void {
  if (!app.isPackaged || process.platform !== 'darwin') return;
  execFile('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', resourcePath('tinytex')], () => undefined);
}

async function createWindow(serverUrl: string): Promise<BrowserWindow> {
  const win = new BrowserWindow({
    width: 1480,
    height: 980,
    minWidth: 900,
    minHeight: 600,
    title: 'Cartella',
    webPreferences: { contextIsolation: true, sandbox: true, plugins: true },
  });

  const isAppUrl = (target: string) => target.startsWith(`${serverUrl}/`) || target === serverUrl;

  // PDF preview/export/attachments open in their own app window (about:blank
  // first, then a blob: or same-origin URL); real web links go to the
  // user's browser; everything else is refused.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url.startsWith('blob:') || isAppUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { width: 1000, height: 1200, webPreferences: { sandbox: true, plugins: true } },
      };
    }
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
  });

  // UI language of the web app (it sets <html lang>), so the native dialog
  // below matches it. Read after each load and in-app navigation -- the
  // dialog itself has to be shown synchronously.
  let uiLanguage = app.getLocale().toLowerCase().startsWith('en') ? 'en' : 'de';
  const refreshUiLanguage = () => {
    win.webContents
      .executeJavaScript('document.documentElement.lang')
      .then((lang: unknown) => {
        if (lang === 'de' || lang === 'en') uiLanguage = lang;
      })
      .catch(() => undefined);
  };
  win.webContents.on('did-finish-load', refreshUiLanguage);
  win.webContents.on('did-navigate-in-page', refreshUiLanguage);

  // The web app's "unsaved changes" guard (beforeunload) would otherwise
  // silently block closing the window -- Electron shows no prompt of its own.
  win.webContents.on('will-prevent-unload', (event) => {
    const en = uiLanguage === 'en';
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: en ? ['Close', 'Cancel'] : ['Schließen', 'Abbrechen'],
      defaultId: 1,
      cancelId: 1,
      message: en ? 'You have unsaved changes.' : 'Es gibt ungespeicherte Änderungen.',
      detail: en ? 'If you close now, they will be lost.' : 'Wenn du jetzt schließt, gehen sie verloren.',
    });
    if (choice === 0) event.preventDefault();
  });

  await win.loadURL(serverUrl);
  return win;
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  await app.whenReady();

  let mainWindow: BrowserWindow | null = null;
  try {
    const { frontendDir } = configureEnvironment();
    clearQuarantineOnTex();
    // Loaded only after configureEnvironment() so the ordering is obvious
    // (the backend reads its paths from those env vars). A separate bundle
    // next to this one (scripts/bundle.mjs), so the CI smoke test can start
    // the exact packaged server without Electron.
    const serverBundle = './server.mjs';
    const { startServer } = (await import(serverBundle)) as typeof import('./server.js');
    const server = await startServer({ host: '127.0.0.1', port: 0, frontendDir, restrictHostHeader: true });
    app.on('will-quit', () => void server.close());

    mainWindow = await createWindow(server.url);
  } catch (err) {
    dialog.showErrorBox(
      'Cartella could not start',
      err instanceof StartupError ? err.message : err instanceof Error ? (err.stack ?? err.message) : String(err),
    );
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  // One window, one local server: closing the window ends the app, also on
  // macOS -- there is nothing useful left running without it.
  app.on('window-all-closed', () => app.quit());
}

void main();
