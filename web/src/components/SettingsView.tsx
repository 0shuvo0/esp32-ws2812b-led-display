import React, { useState } from 'react';
import { Clock, Cpu, Power, RefreshCw, Save, Sparkles, Trash2, Undo2, Volume2, VolumeX } from 'lucide-react';
import { ConnStatus, EspClient } from '../api';
import { FullState, MODES_META } from '../types';

interface SettingsViewProps {
  client: EspClient;
  state: FullState;
  status: ConnStatus;
  onToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ client, state, status, onToast }) => {
  const [hostInput, setHostInput] = useState(client.getHost());
  const [busyAction, setBusyAction] = useState<'reboot' | 'reset' | null>(null);

  const formatTimeMin = (mins: number) => {
    const clamped = Math.max(0, Math.min(1439, Math.round(mins)));
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
    const mm = String(clamped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const parseTimeMin = (val: string) => {
    const [hStr, mStr] = val.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return Math.max(0, Math.min(1439, h * 60 + m));
  };

  const handleSave = async () => {
    const ok = await client.saveToFlash();
    onToast(ok ? 'Saved configuration to ESP32 flash!' : 'Failed to save');
  };

  const handleReboot = async () => {
    if (!window.confirm('Reboot the ESP32 display?')) return;
    setBusyAction('reboot');
    const ok = await client.reboot();
    setBusyAction(null);
    onToast(ok ? 'Rebooting ESP32... reconnecting shortly.' : 'Failed to reboot ESP32');
  };

  const handleFactoryReset = async () => {
    if (!window.confirm('Erase all saved settings and custom texts from ESP32 memory and reboot?')) return;
    setBusyAction('reset');
    const ok = await client.factoryReset();
    setBusyAction(null);
    onToast(ok ? 'Cleared all ESP32 memory. Rebooting...' : 'Failed to clear ESP32 memory');
  };

  return (
    <div className="stack-lg">
      <div className="card stack-md">
        <div className="row-between">
          <div>
            <h2 className="section-title">Device Connection</h2>
            <p className="muted text-xs">
              Connect via mDNS (<code>esp32display.local</code>) or direct LAN IP.
            </p>
          </div>
          <span className={`pill ${status === 'connected' ? 'pill-success' : 'pill-warn'}`}>
            {status === 'connected' ? 'Online' : status === 'connecting' ? 'Connecting' : 'Connection Error'}
          </span>
        </div>

        {status === 'error' && (
          <div className="pill pill-warn" role="alert">
            {client.getError() || `Could not connect to ${client.getHost()}`}
          </div>
        )}

        <div className="add-text-row">
          <input
            className="input-text"
            value={hostInput}
            onChange={(e) => setHostInput(e.target.value)}
            placeholder="esp32display.local"
          />
          <button
            className="btn btn-primary"
            onClick={() => {
              client.setHost(hostInput);
              onToast(`Connecting to ${hostInput}...`);
            }}
          >
            <RefreshCw size={15} /> Connect
          </button>
        </div>

        <div className="stats-grid">
          <div className="stat-box">
            <span className="text-xs muted">IP Address</span>
            <strong>{state.device.ip}</strong>
          </div>
          <div className="stat-box">
            <span className="text-xs muted">Hostname</span>
            <strong>{state.device.hostname}</strong>
          </div>
          <div className="stat-box">
            <span className="text-xs muted">Uptime</span>
            <strong>{Math.floor(state.device.uptimeMs / 1000)}s</strong>
          </div>
        </div>
      </div>

      {/* Sound & Buzzer */}
      <div className="card row-between wrap gap-sm">
        <div className="row gap-sm">
          {state.config.buzzerEnabled ? <Volume2 size={20} color="#38bdf8" /> : <VolumeX size={20} color="#94a3b8" />}
          <div>
            <strong>Passive Buzzer Feedback (GPIO26)</strong>
            <p className="muted text-xs">Touch chimes, Pomodoro alerts, WiFi error alarm & game SFX.</p>
          </div>
        </div>
        <div className="row gap-xs">
          <button className="btn btn-sm" onClick={() => client.sendBuzzer(1047, 80)}>Test Chime</button>
          <button
            className={`btn btn-sm ${state.config.buzzerEnabled ? 'btn-primary' : ''}`}
            onClick={() => client.updateConfig({ buzzerEnabled: !state.config.buzzerEnabled })}
          >
            {state.config.buzzerEnabled ? 'Enabled' : 'Muted'}
          </button>
        </div>
      </div>

      {/* FastLED Temporal Dithering */}
      <div className="card row-between wrap gap-sm">
        <div className="row gap-sm">
          <Sparkles size={20} color={state.config.ditherEnabled ? '#38bdf8' : '#94a3b8'} />
          <div>
            <strong>FastLED Temporal Dithering</strong>
            <p className="muted text-xs">Smooths low-brightness color gradients; disable to eliminate subtle high-frequency flicker.</p>
          </div>
        </div>
        <div className="row gap-xs">
          <button
            className={`btn btn-sm ${state.config.ditherEnabled ? 'btn-primary' : ''}`}
            onClick={() => client.updateConfig({ ditherEnabled: !state.config.ditherEnabled })}
          >
            {state.config.ditherEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </div>

      {/* Auto On / Off Schedule */}
      <div className="card stack-md">
        <div className="row-between wrap gap-sm">
          <div className="row gap-sm">
            <Clock size={20} color={state.config.scheduleEnabled ? '#38bdf8' : '#94a3b8'} />
            <div>
              <strong>Auto On / Off Schedule</strong>
              <p className="muted text-xs">Uses WiFi NTP time. If WiFi is unavailable, the display wakes up automatically.</p>
            </div>
          </div>
          <button
            className={`btn btn-sm ${state.config.scheduleEnabled ? 'btn-primary' : ''}`}
            onClick={() => client.updateConfig({ scheduleEnabled: !state.config.scheduleEnabled })}
          >
            {state.config.scheduleEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="compare-grid">
          <label className="stack-xs">
            <span className="text-xs muted">Turn On Time</span>
            <input
              type="time"
              className="input-text"
              value={formatTimeMin(state.config.scheduleOnMin)}
              onChange={(e) => {
                const m = parseTimeMin(e.target.value);
                if (m !== null) client.updateConfig({ scheduleOnMin: m });
              }}
            />
          </label>
          <label className="stack-xs">
            <span className="text-xs muted">Turn Off Time</span>
            <input
              type="time"
              className="input-text"
              value={formatTimeMin(state.config.scheduleOffMin)}
              onChange={(e) => {
                const m = parseTimeMin(e.target.value);
                if (m !== null) client.updateConfig({ scheduleOffMin: m });
              }}
            />
          </label>
        </div>
      </div>

      {/* Flash Memory Persistence Comparison */}
      <div className="card stack-md">
        <div className="row-between wrap gap-sm">
          <div>
            <h3 className="section-subtitle">Flash Memory Persistence</h3>
            <p className="muted text-xs">
              Boot rule: Power-on restores saved brightness & mode, except Pomodoro/Custom boot into Animated Art.
            </p>
          </div>
          <div className="row gap-xs">
            <button className="btn btn-sm" disabled={!state.dirty} onClick={() => { client.revertFromSaved(); onToast('Reverted to flash settings'); }}>
              <Undo2 size={14} /> Revert
            </button>
            <button className="btn btn-sm btn-primary" onClick={handleSave}>
              <Save size={14} /> Save Current to Flash
            </button>
          </div>
        </div>

        <div className="compare-grid">
          <div className="compare-box">
            <div className="text-xs muted mb-xs">LIVE (CURRENT)</div>
            <div className="text-sm">Mode: <strong>{MODES_META[state.config.mode]?.name}</strong></div>
            <div className="text-sm">Brightness: <strong>{state.config.brightness}</strong></div>
            <div className="text-sm">Pomodoro: <strong>{state.config.pomoWorkMin}m / {state.config.pomoBreakSec}s</strong></div>
            <div className="text-sm">Clock: <strong>{state.config.clock24h ? '24h' : '12h'} ({state.config.weatherCity})</strong></div>
          </div>
          <div className="compare-box">
            <div className="text-xs muted mb-xs">SAVED IN FLASH</div>
            <div className="text-sm">Mode: <strong>{MODES_META[state.savedConfig.mode]?.name}</strong></div>
            <div className="text-sm">Brightness: <strong>{state.savedConfig.brightness}</strong></div>
            <div className="text-sm">Pomodoro: <strong>{state.savedConfig.pomoWorkMin}m / {state.savedConfig.pomoBreakSec}s</strong></div>
            <div className="text-sm">Clock: <strong>{state.savedConfig.clock24h ? '24h' : '12h'} ({state.savedConfig.weatherCity})</strong></div>
          </div>
        </div>
      </div>

      {/* Device Power & Memory Reset */}
      <div className="card row-between wrap gap-sm">
        <div>
          <h3 className="section-subtitle">Device Power & Memory</h3>
          <p className="muted text-xs">
            Reboot the ESP32 or erase all saved flash settings and custom texts.
          </p>
        </div>
        <div className="row gap-xs wrap">
          <button
            className="btn btn-sm"
            disabled={status !== 'connected' || busyAction !== null}
            onClick={handleReboot}
          >
            <Power size={14} /> {busyAction === 'reboot' ? 'Rebooting...' : 'Reboot'}
          </button>
          <button
            className="btn btn-sm btn-danger"
            disabled={status !== 'connected' || busyAction !== null}
            onClick={handleFactoryReset}
          >
            <Trash2 size={14} /> {busyAction === 'reset' ? 'Resetting...' : 'Reset (Clear Memory)'}
          </button>
        </div>
      </div>

      {/* Hardware Pinout Reference */}
      <div className="card stack-sm">
        <div className="row gap-xs">
          <Cpu size={17} color="#c084fc" />
          <strong>ESP32 Pinout Reference</strong>
        </div>
        <div className="pinout-grid">
          <div className="pin-item"><code>GPIO 25</code><span>WS2812B 9×11 Data</span></div>
          <div className="pin-item"><code>GPIO 34</code><span>MAX4466 Mic ADC</span></div>
          <div className="pin-item"><code>GPIO 26</code><span>Passive Buzzer (Low-Trig)</span></div>
          <div className="pin-item"><code>GPIO 27</code><span>DHT22 Temp & Humidity</span></div>
        </div>
      </div>
    </div>
  );
};
