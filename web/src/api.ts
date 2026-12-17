import { AppConfig, DEFAULT_STATE, FullState } from './types';

export type ConnStatus = 'connecting' | 'connected' | 'error';

const LS_HOST_KEY = 'esp32_matrix_host';
function isLanHost(hostname: string): boolean {
  return (
    hostname.endsWith('.local') ||
    /^192\.168\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  );
}

export function getDefaultHost(): string {
  if (typeof window !== 'undefined') {
    const paramHost = new URLSearchParams(window.location.search).get('host')?.trim();
    if (paramHost) {
      setSavedHost(paramHost);
      return paramHost;
    }
  }
  const saved = localStorage.getItem(LS_HOST_KEY);
  if (saved) return saved;
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'http:' &&
    window.location.hostname &&
    isLanHost(window.location.hostname)
  ) {
    return window.location.host;
  }
  return 'esp32display.local';
}

export function setSavedHost(host: string) {
  localStorage.setItem(LS_HOST_KEY, host.trim());
}

export class EspClient {
  private host: string;
  private ws: WebSocket | null = null;
  private status: ConnStatus = 'connecting';
  private state: FullState = structuredClone(DEFAULT_STATE);
  private onStateCb: ((st: FullState, status: ConnStatus) => void) | null = null;
  private reconnectTimer: number | null = null;
  private lastError = '';
  private destroyed = false;

  constructor(host?: string) {
    this.host = host || getDefaultHost();
  }

  private recomputeDirty() {
    const a = this.state.config;
    const b = this.state.savedConfig;
    const diff = JSON.stringify(a) !== JSON.stringify(b);
    this.state.dirty = diff;
  }

  public getHost() {
    return this.host;
  }

  public setHost(newHost: string) {
    let value = newHost.trim() || 'esp32display.local';
    if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
    try {
      const url = new URL(value);
      url.pathname = '';
      url.search = '';
      url.hash = '';
      this.host = url.origin;
    } catch {
      this.host = 'http://esp32display.local';
    }
    setSavedHost(this.host);
    this.connect();
  }

  public getError() {
    return this.lastError;
  }

  public onState(cb: (st: FullState, status: ConnStatus) => void) {
    this.onStateCb = cb;
    cb(this.state, this.status);
  }

  private emitState() {
    this.onStateCb?.({ ...this.state }, this.status);
  }

  private httpUrl(path: string): string {
    const value = /^https?:\/\//i.test(this.host) ? this.host : `http://${this.host}`;
    return `${value.replace(/\/$/, '')}${path}`;
  }

  private wsUrl(): string {
    const value = /^https?:\/\//i.test(this.host) ? this.host : `http://${this.host}`;
    const url = new URL(value);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.pathname = '';
    url.search = '';
    url.hash = '';
    url.port = '81';
    return url.toString().replace(/\/$/, '');
  }

  public async connect() {
    if (this.destroyed) return;
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.status = 'connecting';
    this.emitState();

    // Try fast HTTP /api/state first with 1800ms timeout
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 1800);
      const res = await fetch(this.httpUrl('/api/state'), { signal: ctrl.signal });
      window.clearTimeout(t);
      if (!res.ok) throw new Error('HTTP error');
      const data = (await res.json()) as FullState;
      this.state = data;
      this.lastError = '';
      this.status = 'connected';
      this.emitState();
      this.openWebSocket();
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        this.lastError = `Connection timed out for ${this.host}`;
      } else if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
        this.lastError = `Could not reach ${this.host}. On HTTPS (Netlify), allow "Insecure content" in browser Site Settings for this site, or open http://${this.host.replace(/^https?:\/\//, '')} directly.`;
      } else {
        this.lastError = `Could not connect to ${this.host}`;
      }
      this.status = 'error';
      this.emitState();
      this.scheduleReconnect();
    }
  }

  private openWebSocket() {
    if (this.destroyed) return;
    let opened = false;
    try {
      const ws = new WebSocket(this.wsUrl());
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        opened = true;
        this.lastError = '';
        this.status = 'connected';
        this.emitState();
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'state' && msg.data) {
              this.state = msg.data;
              this.status = 'connected';
              this.emitState();
            }
          } catch {}
        }
      };
      ws.onclose = () => {
        if (opened && !this.destroyed && this.status === 'connected') {
          this.lastError = `Disconnected from ${this.host}`;
          this.status = 'error';
          this.emitState();
          this.scheduleReconnect();
        }
      };
      ws.onerror = () => {
        ws.close();
      };
      this.ws = ws;
    } catch {
      // HTTP control still works even if WebSocket is blocked
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.destroyed) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.destroyed && this.status !== 'connected') {
        this.connect();
      }
    }, 8000);
  }

  public destroy() {
    this.destroyed = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.ws) this.ws.close();
  }

  public async updateConfig(patch: Partial<AppConfig> & { style?: number; save?: boolean; loop?: boolean; loopMode?: number }) {
    if (this.status !== 'connected') return;
    // Optimistically apply locally for snappy UI
    const cfg = {
      ...this.state.config,
      styles: [...this.state.config.styles],
      loopStyles: [...(this.state.config.loopStyles || [false, false, false, false, false, false])],
    };
    Object.assign(cfg, patch);
    if (typeof patch.style === 'number') {
      cfg.styles[cfg.mode] = patch.style;
    }
    if (typeof patch.loop === 'boolean') {
      const lm = typeof patch.loopMode === 'number' ? patch.loopMode : cfg.mode;
      if (lm >= 0 && lm < cfg.loopStyles.length) {
        cfg.loopStyles[lm] = patch.loop;
      }
    }
    this.state.config = cfg;
    if (patch.save) {
      this.state.savedConfig = { ...cfg, styles: [...cfg.styles], loopStyles: [...cfg.loopStyles] };
    }
    if (!this.state.pomodoro.running && this.state.pomodoro.remainingMs === this.state.pomodoro.totalMs) {
      const ms = this.state.pomodoro.phase === 0 ? cfg.pomoWorkMin * 60000 : cfg.pomoBreakSec * 1000;
      this.state.pomodoro.totalMs = ms;
      this.state.pomodoro.remainingMs = ms;
    }
    this.recomputeDirty();
    this.emitState();

    if (this.status === 'connected') {
      try {
        const res = await fetch(this.httpUrl('/api/config'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          this.state = await res.json();
          this.emitState();
        }
      } catch {}
    }
  }

  public async saveToFlash() {
    if (this.status === 'connected') {
      const res = await fetch(this.httpUrl('/api/save'), { method: 'POST' });
      if (res.ok) {
        this.state = await res.json();
        this.emitState();
      }
      return res.ok;
    }
    return false;
  }

  public async revertFromSaved() {
    if (this.status === 'connected') {
      const res = await fetch(this.httpUrl('/api/revert'), { method: 'POST' });
      if (res.ok) {
        this.state = await res.json();
        this.emitState();
      }
      return;
    }
  }

  public async reboot(): Promise<boolean> {
    if (this.status !== 'connected') return false;
    try {
      const res = await fetch(this.httpUrl('/api/reboot'), { method: 'POST' });
      if (res.ok) {
        window.setTimeout(() => {
          if (!this.destroyed) this.connect();
        }, 3500);
      }
      return res.ok;
    } catch {
      return false;
    }
  }

  public async factoryReset(): Promise<boolean> {
    if (this.status !== 'connected') return false;
    try {
      const res = await fetch(this.httpUrl('/api/reset'), { method: 'POST' });
      if (res.ok) {
        window.setTimeout(() => {
          if (!this.destroyed) this.connect();
        }, 3500);
      }
      return res.ok;
    } catch {
      return false;
    }
  }

  public async sendTouch(action: 'mode_change' | 'mode_next' | 'timer_tap' | 'timer_reset') {
    if (this.status === 'connected') {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ cmd: 'touch', action }));
        return;
      }
      const res = await fetch(this.httpUrl('/api/touch'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        this.state = await res.json();
        this.emitState();
      }
      return;
    }
  }

  public async sendTimer(action: 'start' | 'pause' | 'toggle' | 'reset' | 'skip') {
    if (this.status === 'connected') {
      const res = await fetch(this.httpUrl('/api/timer'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        this.state = await res.json();
        this.emitState();
      }
      return;
    }
  }

  public async manageText(payload: { action: 'add' | 'update' | 'remove' | 'select'; index?: number; line1?: string; line2?: string }) {
    if (this.status === 'connected') {
      const res = await fetch(this.httpUrl('/api/texts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        this.state = await res.json();
        this.emitState();
      }
      return;
    }
  }

  public sendCustomFrame(rgb297: Uint8Array) {
    if (this.status === 'connected') {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const pkt = new Uint8Array(1 + 297);
        pkt[0] = 0x02;
        pkt.set(rgb297.subarray(0, 297), 1);
        this.ws.send(pkt);
        return;
      }
      const hex = Array.from(rgb297.subarray(0, 297))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      fetch(this.httpUrl('/api/frame'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hex }),
      }).catch(() => {});
    }
  }

  public sendBuzzer(freq: number, ms: number) {
    if (this.status === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ cmd: 'buzzer', freq, ms }));
    }
  }
}
