import React from 'react';
import {
  Activity,
  Clock,
  Cpu,
  Gamepad2,
  Hand,
  Pause,
  Play,
  Power,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Sun,
  Timer,
  Type,
  Undo2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConnStatus, EspClient } from '../api';
import { renderModeStyleSim } from '../ledSim';
import { DisplayMode, FullState, MODES_META } from '../types';
import { MatrixCanvas } from './MatrixCanvas';

interface DashboardViewProps {
  client: EspClient;
  state: FullState;
  status: ConnStatus;
  onNavigate: (tab: 'dashboard' | 'modes' | 'studio' | 'settings') => void;
  onToast: (msg: string) => void;
}

const MODE_ICONS: Record<DisplayMode, React.ReactNode> = {
  [DisplayMode.ART]: <Sparkles size={20} />,
  [DisplayMode.AUDIO]: <Activity size={20} />,
  [DisplayMode.CLOCK]: <Clock size={20} />,
  [DisplayMode.POMODORO]: <Timer size={20} />,
  [DisplayMode.TEXT]: <Type size={20} />,
  [DisplayMode.CUSTOM]: <Cpu size={20} />,
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  client,
  state,
  status,
  onNavigate,
  onToast,
}) => {
  const curModeMeta = MODES_META[state.config.mode] || MODES_META[0];
  const curStyleIdx = state.config.styles[state.config.mode] ?? 0;
  const curStyleMeta = curModeMeta.styles[curStyleIdx] || curModeMeta.styles[0];

  const briPct = Math.round((state.config.brightness / 255) * 100);
  const isPowerOn = state.config.powerOn !== false;

  const handleSave = async () => {
    const ok = await client.saveToFlash();
    onToast(ok ? 'Configuration saved to ESP32 flash!' : 'Failed to save to flash');
  };

  return (
    <div className="stack-lg">
      {/* Persistent vs Temporary banner */}
      <div className={`persistence-bar ${state.dirty ? 'dirty' : 'clean'}`}>
        <div className="row gap-sm">
          <span className={`pill ${state.dirty ? 'pill-warn' : 'pill-success'}`}>
            {state.dirty ? 'Temporary Changes (Unsaved)' : 'Saved in Flash'}
          </span>
          <span className="muted text-xs hide-mobile">
            {state.dirty
              ? 'Changes are live now. Save to persist across power-off.'
              : 'Brightness & mode settings match flash memory.'}
          </span>
        </div>
        {state.dirty && (
          <div className="row gap-xs">
            <button className="btn btn-sm" onClick={() => { client.revertFromSaved(); onToast('Reverted to flash config'); }}>
              <Undo2 size={14} /> Revert
            </button>
            <button className="btn btn-sm btn-primary" onClick={handleSave}>
              <Save size={14} /> Save to Flash
            </button>
          </div>
        )}
      </div>

      {/* Hero Grid: Live Preview + Master Controls */}
      <div className="dash-hero-grid">
        <div className="card center-col gap-md">
          <div className="row-between full-w">
            <div className="badge-row">
              <span className="pill" style={{ borderColor: curModeMeta.accent }}>
                {curModeMeta.shortName}: {curStyleMeta?.name}
              </span>
              {status === 'connected' && (
                <span className={`pill ${isPowerOn ? 'pill-muted' : 'pill-warn'}`}>
                  {isPowerOn ? 'Hardware Live' : 'Output Off'}
                </span>
              )}
            </div>
            <button
              className={`btn btn-sm ${isPowerOn ? 'btn-success' : 'btn-danger'}`}
              disabled={status !== 'connected'}
              onClick={() => {
                const next = !isPowerOn;
                client.updateConfig({ powerOn: next });
                onToast(next ? 'Display & outputs turned ON' : 'Display & outputs turned OFF');
              }}
              title="Turn all LEDs, sensor readings, and buzzer output on or off"
            >
              <Power size={14} /> {isPowerOn ? 'ON' : 'OFF'}
            </button>
          </div>

          <MatrixCanvas
            animateFrame={
              isPowerOn
                ? (nowMs) => renderModeStyleSim(state.config.mode, curStyleIdx, nowMs, state.config, state.pomodoro, state.texts, state.device.weather)
                : undefined
            }
            frame={isPowerOn ? undefined : null}
            brightness={isPowerOn ? state.config.brightness : 0}
            size="lg"
          />

          {/* Quick Mode / Style / Timer Controls */}
          <div className="touch-bar full-w">
            <button className="btn btn-sm" onClick={() => client.sendTouch('mode_change')}>
              <Hand size={14} /> Next Mode
            </button>
            <button className="btn btn-sm" onClick={() => client.sendTouch('mode_next')}>
              <Hand size={14} /> Next Style
            </button>
            <button
              className="btn btn-sm"
              onClick={() => client.sendTouch('timer_tap')}
              onContextMenu={(e) => {
                e.preventDefault();
                client.sendTouch('timer_reset');
              }}
              title="Tap to start/pause timer; right-click or use Reset in Timer mode"
            >
              <Timer size={14} /> Timer
            </button>
            <button
              className={`btn btn-sm ${state.config.randomMode ? 'btn-primary' : ''}`}
              disabled={status !== 'connected'}
              onClick={() => {
                const next = !state.config.randomMode;
                client.updateConfig({ randomMode: next });
                onToast(next ? 'Random Mode enabled (cycling every 8s)' : 'Random Mode disabled');
              }}
              title="Cycle a random style in a random mode (excluding Custom) every 8 seconds"
            >
              <Shuffle size={14} /> {state.config.randomMode ? 'Random: ON' : 'Random'}
            </button>
          </div>
        </div>

        {/* Right column: Status, Brightness, Quick Mode Context */}
        <div className="stack-md">
          {/* Device Status Card */}
          <div className="card stack-sm">
            <div className="row-between">
              <div className="row gap-xs">
                {status === 'connected' ? <Wifi size={17} color="#34d399" /> : <WifiOff size={17} color="#fbbf24" />}
                <strong>{status === 'connected' ? 'ESP32 Connected' : status === 'connecting' ? 'Connecting to ESP32' : 'ESP32 Connection Failed'}</strong>
              </div>
              <span className={`pill ${status === 'connected' ? 'pill-success' : 'pill-warn'}`}>
                {status === 'connected' ? state.device.ip : status === 'connecting' ? 'Please wait' : 'Offline'}
              </span>
            </div>
            {status === 'error' && (
              <p className="text-xs" role="alert">{client.getError()}</p>
            )}
            <div className="stats-grid">
              <div className="stat-box">
                <span className="text-xs muted">Time</span>
                <strong>{state.device.localTime}</strong>
              </div>
              <div className="stat-box">
                <span className="text-xs muted">Weather ({state.config.weatherCity})</span>
                <strong>
                  {state.device.weather.valid ? `${state.device.weather.tempC}°C ${state.device.weather.label}` : '--'}
                </strong>
              </div>
              <div className="stat-box">
                <span className="text-xs muted">WiFi Signal</span>
                <strong>{status === 'connected' ? `${state.device.rssi} dBm` : '--'}</strong>
              </div>
            </div>
          </div>

          {/* Brightness Control Card */}
          <div className="card stack-sm">
            <div className="row-between">
              <div className="row gap-xs">
                <Sun size={17} color="#facc15" />
                <strong>Max Brightness</strong>
              </div>
              <span className="pill">{briPct}% ({state.config.brightness}/255)</span>
            </div>
            <input
              className="range-lg"
              type="range"
              min={5}
              max={255}
              value={state.config.brightness}
              onChange={(e) => client.updateConfig({ brightness: Number(e.target.value) })}
            />
            <div className="row gap-xs wrap">
              {[
                { label: 'Night 15%', val: 38 },
                { label: 'Cozy 35%', val: 90 },
                { label: 'Bright 70%', val: 178 },
                { label: 'Max 100%', val: 255 },
              ].map((p) => (
                <button
                  key={p.label}
                  className={`btn btn-xs ${Math.abs(state.config.brightness - p.val) < 10 ? 'btn-primary' : ''}`}
                  onClick={() => client.updateConfig({ brightness: p.val })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Contextual Quick Actions */}
          <div className="card stack-sm">
            <div className="row-between">
              <strong>Quick Mode Actions</strong>
              <button className="btn btn-xs" onClick={() => onNavigate('modes')}>Customize →</button>
            </div>

            {state.config.mode === DisplayMode.POMODORO ? (
              <div className="row-between">
                <div>
                  <div className="text-xs muted">{state.pomodoro.phase === 0 ? 'FOCUS' : 'BREAK'}</div>
                  <div className="pomo-digits-sm">
                    {String(Math.floor(Math.ceil(state.pomodoro.remainingMs / 1000) / 60)).padStart(2, '0')}:
                    {String(Math.ceil(state.pomodoro.remainingMs / 1000) % 60).padStart(2, '0')}
                  </div>
                </div>
                <div className="row gap-xs">
                  <button className="btn btn-sm btn-primary" onClick={() => client.sendTimer('toggle')}>
                    {state.pomodoro.running ? <Pause size={15} /> : <Play size={15} />}
                    {state.pomodoro.running ? 'Pause' : 'Start'}
                  </button>
                  <button className="btn btn-sm" onClick={() => client.sendTimer('reset')}>
                    <RotateCcw size={15} />
                  </button>
                </div>
              </div>
            ) : state.config.mode === DisplayMode.CUSTOM ? (
              <button className="btn btn-primary full-w" onClick={() => onNavigate('studio')}>
                <Gamepad2 size={16} /> Open Games & Pixel Studio
              </button>
            ) : (
              <div className="row gap-xs wrap">
                <button className="btn btn-sm" onClick={() => onNavigate('modes')}>
                  Browse {curModeMeta.styles.length} {curModeMeta.shortName} Styles
                </button>
                <button className="btn btn-sm btn-primary" onClick={() => onNavigate('studio')}>
                  <Gamepad2 size={15} /> Play Arcade Games
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visual Mode Selection Cards */}
      <div>
        <div className="row-between mb-sm">
          <h3 className="section-subtitle">Display Modes</h3>
          <span className="muted text-xs">Tap a mode to activate, or open Modes to browse all 46 styles</span>
        </div>
        <div className="mode-cards-grid">
          {MODES_META.map((m) => {
            const active = state.config.mode === m.id;
            const stIdx = state.config.styles[m.id] ?? 0;
            const stMeta = m.styles[stIdx] || m.styles[0];
            return (
              <button
                key={m.id}
                className={`mode-card ${active ? 'active' : ''}`}
                style={{ '--accent': m.accent } as React.CSSProperties}
                onClick={() => client.updateConfig({ mode: m.id })}
              >
                <div className="mode-card-left">
                  <MatrixCanvas
                    size="sm"
                    brightness={220}
                    animateFrame={(now) =>
                      renderModeStyleSim(
                        m.id,
                        stIdx,
                        now,
                        state.config,
                        state.pomodoro,
                        state.texts,
                        state.device.weather
                      )
                    }
                  />
                </div>
                <div className="mode-card-body">
                  <div className="row-between">
                    <span className="mode-card-icon" style={{ color: m.accent }}>{MODE_ICONS[m.id]}</span>
                    {active && <span className="pill pill-success">Active</span>}
                  </div>
                  <div className="mode-card-title">{m.name}</div>
                  <div className="mode-card-sub">{stMeta.name} • {m.styles.length} styles</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
