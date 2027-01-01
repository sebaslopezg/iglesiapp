import { useState } from "react";
import {
  Check,
  Copy,
  Monitor,
  Play,
  Smartphone,
  Square,
  UserX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type {
  ClientPermissions,
  ConnectedClientInfo,
  RemoteServerStatus,
} from "../services/remoteService";

interface DevicesViewProps {
  serverStatus: RemoteServerStatus;
  clients: ConnectedClientInfo[];
  portInput: string;
  serverError: string | null;
  busyAction: boolean;
  onChangePortInput: (value: string) => void;
  onStartServer: () => void;
  onStopServer: () => void;
  onUpdatePermissions: (
    clientId: string,
    permissions: ClientPermissions
  ) => void;
  onKickClient: (clientId: string) => void;
}

interface PermissionSwitchProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

function PermissionSwitch({ label, checked, onToggle }: PermissionSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
        checked
          ? "border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:bg-slate-800"
      }`}
    >
      <span>{label}</span>
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-primary-600 dark:bg-primary-500" : "bg-slate-300 dark:bg-slate-600"
        }`}
      >
        <span
          className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-3.5" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

export function DevicesView({
  serverStatus,
  clients,
  portInput,
  serverError,
  busyAction,
  onChangePortInput,
  onStartServer,
  onStopServer,
  onUpdatePermissions,
  onKickClient,
}: DevicesViewProps) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Dispositivos conectados
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    serverStatus.running
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {serverStatus.running ? (
                    <>
                      <Wifi className="h-3.5 w-3.5" />
                      Servidor activo
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5" />
                      Servidor detenido
                    </>
                  )}
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Permite que celulares y computadoras en la misma red Wi-Fi vean
                la Biblia y el Himnario en vivo.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="remote-server-port"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Puerto
                </label>
                <input
                  id="remote-server-port"
                  type="number"
                  min={1024}
                  max={65535}
                  placeholder=""
                  value={portInput}
                  disabled={serverStatus.running || busyAction}
                  onChange={(e) => onChangePortInput(e.target.value)}
                  className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {serverStatus.running ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={onStopServer}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
                >
                  <Square className="h-4 w-4" />
                  Detener servidor
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={onStartServer}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:opacity-60 dark:bg-primary-500 dark:hover:bg-primary-400"
                >
                  <Play className="h-4 w-4" />
                  Iniciar servidor
                </button>
              )}
            </div>
          </div>

          {serverError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {serverError}
            </div>
          )}

          {serverStatus.running && serverStatus.urls.length > 0 && (
            <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Dirección para conectarse en la red local
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {serverStatus.urls.map((url) => {
                  const isCopied = copiedUrl === url;
                  return (
                    <div
                      key={url}
                      className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        <QRCodeSVG
                          value={url}
                          size={104}
                          level="M"
                          includeMargin={false}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Escanea el código QR desde tu celular o abre este
                          enlace:
                        </p>
                        <p className="break-all select-all text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {url}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(url)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar enlace
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Lista de dispositivos ({clients.length})
            </h2>
          </div>

          {!serverStatus.running ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Inicia el servidor para permitir conexiones desde celulares o
              computadoras.
            </div>
          ) : clients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Esperando dispositivos... Abre el enlace anterior desde el
              navegador de un celular o PC en la misma red.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {clients.map((client) => {
                const isMobile = client.device_type === "mobile";
                const connectedTime = new Date(
                  client.connected_at * 1000
                ).toLocaleTimeString();

                return (
                  <div
                    key={client.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {isMobile ? (
                          <Smartphone className="h-5 w-5" />
                        ) : (
                          <Monitor className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {client.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {client.ip} · Conectado a las {connectedTime}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <PermissionSwitch
                        label="Controlar Biblia"
                        checked={client.permissions.can_control_bible}
                        onToggle={() =>
                          onUpdatePermissions(client.id, {
                            ...client.permissions,
                            can_control_bible:
                              !client.permissions.can_control_bible,
                          })
                        }
                      />
                      <PermissionSwitch
                        label="Controlar Himnario"
                        checked={client.permissions.can_control_hymnal}
                        onToggle={() =>
                          onUpdatePermissions(client.id, {
                            ...client.permissions,
                            can_control_hymnal:
                              !client.permissions.can_control_hymnal,
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() => onKickClient(client.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Expulsar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
