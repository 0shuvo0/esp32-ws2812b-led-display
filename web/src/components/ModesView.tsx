import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Cpu,
  Eye,
  Flame,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Type,
} from 'lucide-react';
import { EspClient } from '../api';
import { renderModeStyleSim } from '../ledSim';
import { DisplayMode, FullState, MODES_META } from '../types';
import { MatrixCanvas } from './MatrixCanvas';

interface ModesViewProps {
  client: EspClient;
  state: FullState;
  onToast: (msg: string) => void;
  onOpenStudio: () => void;
}

const MODE_ICONS: Record<DisplayMode, React.ReactNode> = {
  [DisplayMode.ART]: <Sparkles size={18} />,
  [DisplayMode.AUDIO]: <Activity size={18} />,
  [DisplayMode.CLOCK]: <Clock size={18} />,
  [DisplayMode.POMODORO]: <Timer size={18} />,
  [DisplayMode.TEXT]: <Type size={18} />,
  [DisplayMode.CUSTOM]: <Cpu size={18} />,
};

const CITY_PRESETS = [
  { city: 'Dhaka', lat: 23.8103, lon: 90.4125, tz: 360 },
  { city: 'Tokyo', lat: 35.6762, lon: 139.6503, tz: 540 },
  { city: 'London', lat: 51.5072, lon: -0.1276, tz: 0 },
  { city: 'New York', lat: 40.7128, lon: -74.006, tz: -300 },
  { city: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 480 },
];

export const ModesView: React.FC<ModesViewProps> = ({ client, state, onToast, onOpenStudio }) => {
  const [selectedMode, setSelectedMode] = useState<DisplayMode>(state.config.mode);
  const [tagFilter, setTagFilter] = useState<'All' | 'Popular' | 'Creative' | 'Subtle'>('All');
  const [previewStyle, setPreviewStyle] = useState<number | null>(null);
  const [newL1, setNewL1] = useState('');
  const [newL2, setNewL2] = useState('');

  const modeMeta = useMemo(() => MODES_META.find((m) => m.id === selectedMode) || MODES_META[0], [selectedMode]);
  const activeStyleForMode = state.config.styles[selectedMode] ?? 0;
  const shownStyle = previewStyle !== null ? previewStyle : activeStyleForMode;

  const filteredStyles = useMemo(() => {
    if (tagFilter === 'All') return modeMeta.styles;
    return modeMeta.styles.filter((s) => s.tag === tagFilter);
  }, [modeMeta, tagFilter]);

  const applyModeAndStyle = (mode: DisplayMode, style: number) => {
    setPreviewStyle(null);
    client.updateConfig({ mode, style });
    const sName = MODES_META[mode]?.styles[style]?.name || '';
    onToast(`Applied ${MODES_META[mode].shortName}: ${sName}`);
  };

  const formatRemaining = (ms: number) => {
    const sec = Math.ceil(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toHexStr = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
  const fromHexStr = (s: string) => parseInt(s.replace('#', ''), 16) || 0;

  return (
    <div className="stack-lg">
      {/* Mode selector strip */}
      <div className="mode-pill-strip">
        {MODES_META.map((m) => {
          const isCurrentHw = state.config.mode === m.id;
          const isViewing = selectedMode === m.id;
          return (
            <button
              key={m.id}
              className={`mode-tab ${isViewing ? 'active' : ''}`}
              style={{ '--accent': m.accent } as React.CSSProperties}
              onClick={() => {
                setSelectedMode(m.id);
                setPreviewStyle(null);
                setTagFilter('All');
              }}
            >
              <span className="mode-tab-icon">{MODE_ICONS[m.id]}</span>
              <span>{m.shortName}</span>
              {isCurrentHw && <span className="dot-live" title="Active on display" />}
            </button>
          );
        })}
      </div>

      {/* Mode Header + Live Preview Stage + Mode-Specific Controls */}
      <div className="mode-hero-grid">
        <div className="card center-col gap-sm">
          <div className="row-between full-w">
            <span className="pill" style={{ borderColor: modeMeta.accent }}>
              {previewStyle !== null ? (
                <><Eye size={13} /> Previewing: {modeMeta.styles[shownStyle]?.name}</>
              ) : (
                <><Flame size={13} /> {modeMeta.styles[shownStyle]?.name}</>
              )}
            </span>
            {previewStyle !== null && (
              <button className="btn btn-sm btn-primary" onClick={() => applyModeAndStyle(selectedMode, previewStyle)}>
                <Check size={14} /> Apply
              </button>
            )}
          </div>
          <MatrixCanvas
            brightness={Math.max(120, state.config.brightness)}
            size="md"
            animateFrame={(now) =>
              renderModeStyleSim(
                selectedMode,
                shownStyle,
                now,
                state.config,
                state.pomodoro,
                state.texts,
                state.device.weather
              )
            }
          />
          <p className="muted text-xs text-center">{modeMeta.styles[shownStyle]?.description}</p>
        </div>

        {/* Mode-specific settings */}
        <div className="card stack-md">
          <div className="row-between">
            <div>
              <h2 className="section-title">{modeMeta.name} Settings</h2>
              <p className="muted text-xs">{modeMeta.description}</p>
            </div>
            {(state.config.mode !== selectedMode) && (
              <button className="btn btn-sm btn-primary" onClick={() => applyModeAndStyle(selectedMode, shownStyle)}>
                Switch Here
              </button>
            )}
          </div>

          {selectedMode !== DisplayMode.CUSTOM && (
            <div className="row-between">
              <div>
                <span className="text-sm">Loop Styles</span>
                <p className="muted text-xs">Automatically cycle through all {modeMeta.styles.length} styles every 8s.</p>
              </div>
              <button
                className={`btn btn-sm ${state.config.loopStyles?.[selectedMode] ? 'btn-primary' : ''}`}
                onClick={() =>
                  client.updateConfig({
                    loop: !state.config.loopStyles?.[selectedMode],
                    loopMode: selectedMode,
                  })
                }
              >
                <Repeat size={14} /> {state.config.loopStyles?.[selectedMode] ? 'Loop: ON' : 'Loop: OFF'}
              </button>
            </div>
          )}

          {selectedMode === DisplayMode.ART && (
            <div className="stack-sm">
              <div className="slider-row">
                <span className="text-sm">Animation Speed ({state.config.artSpeed}%)</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={state.config.artSpeed}
                  onChange={(e) => client.updateConfig({ artSpeed: Number(e.target.value) })}
                />
              </div>
              <p className="muted text-xs">
                16 handcrafted 9×11 animations — mix vibrant neon shaders with subtle ambient lamps.
              </p>
            </div>
          )}

          {selectedMode === DisplayMode.AUDIO && (
            <div className="stack-sm">
              <div className="slider-row">
                <span className="text-sm">Microphone Gain ({state.config.audioGain}%)</span>
                <input
                  type="range"
                  min={20}
                  max={200}
                  value={state.config.audioGain}
                  onChange={(e) => client.updateConfig({ audioGain: Number(e.target.value) })}
                />
              </div>
              <p className="muted text-xs">
                MAX4466 mic on GPIO34 samples 9 logarithmic FFT bands with adaptive noise floor.
              </p>
            </div>
          )}

          {selectedMode === DisplayMode.CLOCK && (
            <div className="stack-sm">
              <div className="row-between">
                <span className="text-sm">Time Format</span>
                <div className="seg-inline">
                  <button
                    className={`btn btn-xs ${state.config.clock24h ? 'btn-primary' : ''}`}
                    onClick={() => client.updateConfig({ clock24h: true })}
                  >
                    24-Hour
                  </button>
                  <button
                    className={`btn btn-xs ${!state.config.clock24h ? 'btn-primary' : ''}`}
                    onClick={() => client.updateConfig({ clock24h: false })}
                  >
                    12-Hour
                  </button>
                </div>
              </div>

              <div className="row-between wrap gap-xs">
                <span className="text-sm">City & Timezone ({state.config.weatherCity})</span>
                <select
                  className="input-select"
                  value={state.config.weatherCity}
                  onChange={(e) => {
                    const p = CITY_PRESETS.find((c) => c.city === e.target.value);
                    if (p) {
                      client.updateConfig({
                        weatherCity: p.city,
                        weatherLat: p.lat,
                        weatherLon: p.lon,
                        gmtOffsetMin: p.tz,
                      });
                    }
                  }}
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} (UTC{c.tz >= 0 ? `+${c.tz / 60}` : c.tz / 60})
                    </option>
                  ))}
                </select>
              </div>
              <div className="badge-row">
                <span className="pill pill-muted">
                  NTP: {state.device.timeSynced ? state.device.localTime : 'Waiting for WiFi'}
                </span>
                <span className="pill pill-muted">
                  Weather: {state.device.weather.valid ? `${state.device.weather.tempC}°C ${state.device.weather.label}` : 'Pending'}
                </span>
              </div>
            </div>
          )}

          {selectedMode === DisplayMode.POMODORO && (
            <div className="stack-sm">
              <div className="pomo-readout">
                <div>
                  <div className="text-xs muted">{state.pomodoro.phase === 0 ? 'FOCUS SESSION' : 'REST BREAK'}</div>
                  <div className="pomo-digits">{formatRemaining(state.pomodoro.remainingMs)}</div>
                </div>
                <div className="row gap-xs">
                  <button className="btn btn-primary" onClick={() => client.sendTimer('toggle')}>
                    {state.pomodoro.running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Start</>}
                  </button>
                  <button className="btn" onClick={() => client.sendTimer('reset')} title="Reset">
                    <RotateCcw size={16} />
                  </button>
                  <button className="btn" onClick={() => client.sendTimer('skip')} title="Skip Phase">
                    <SkipForward size={16} />
                  </button>
                </div>
              </div>
              <div className="slider-row">
                <span className="text-xs">Focus: {state.config.pomoWorkMin}m</span>
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={state.config.pomoWorkMin}
                  onChange={(e) => client.updateConfig({ pomoWorkMin: Number(e.target.value) })}
                />
              </div>
              <div className="slider-row">
                <span className="text-xs">Break: {state.config.pomoBreakSec}s</span>
                <input
                  type="range"
                  min={10}
                  max={600}
                  step={5}
                  value={state.config.pomoBreakSec}
                  onChange={(e) => client.updateConfig({ pomoBreakSec: Number(e.target.value) })}
                />
              </div>
            </div>
          )}

          {selectedMode === DisplayMode.TEXT && (
            <div className="stack-sm">
              <div className="text-list">
                {state.texts.map((t, idx) => (
                  <div
                    key={idx}
                    className={`text-item-row ${state.config.activeTextIdx === idx ? 'active' : ''}`}
                    onClick={() => client.manageText({ action: 'select', index: idx })}
                  >
                    <div className="text-item-lines">
                      <strong>{t.line1 || '(blank)'}</strong>
                      <span className="muted text-xs">{t.line2 || ' '}</span>
                    </div>
                    {state.texts.length > 1 && (
                      <button
                        className="icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          client.manageText({ action: 'remove', index: idx });
                        }}
                        aria-label="Delete text"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="add-text-row">
                <input
                  className="input-text"
                  placeholder="Line 1 (e.g. COFFEE)"
                  maxLength={32}
                  value={newL1}
                  onChange={(e) => setNewL1(e.target.value)}
                />
                <input
                  className="input-text"
                  placeholder="Line 2 (e.g. TIME!)"
                  maxLength={32}
                  value={newL2}
                  onChange={(e) => setNewL2(e.target.value)}
                />
                <button
                  className="btn btn-primary"
                  disabled={!newL1.trim() && !newL2.trim()}
                  onClick={() => {
                    client.manageText({ action: 'add', line1: newL1.trim().toUpperCase(), line2: newL2.trim().toUpperCase() });
                    setNewL1('');
                    setNewL2('');
                    onToast('Added new message');
                  }}
                >
                  <Plus size={16} /> Add
                </button>
              </div>

              <div className="row-between wrap gap-sm">
                <div className="slider-row" style={{ flex: 1 }}>
                  <span className="text-xs">Speed: {state.config.textSpeed}%</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={state.config.textSpeed}
                    onChange={(e) => client.updateConfig({ textSpeed: Number(e.target.value) })}
                  />
                </div>
                <div className="row gap-xs">
                  <label className="color-chip">
                    <span className="text-xs">L1</span>
                    <input
                      type="color"
                      value={toHexStr(state.config.textColor1)}
                      onChange={(e) => client.updateConfig({ textColor1: fromHexStr(e.target.value) })}
                    />
                  </label>
                  <label className="color-chip">
                    <span className="text-xs">L2</span>
                    <input
                      type="color"
                      value={toHexStr(state.config.textColor2)}
                      onChange={(e) => client.updateConfig({ textColor2: fromHexStr(e.target.value) })}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {selectedMode === DisplayMode.CUSTOM && (
            <div className="stack-sm">
              <p className="muted text-sm">
                Stream games, custom pixel art animations, images, or webcam video over WiFi WebSocket.
              </p>
              <button className="btn btn-primary" onClick={onOpenStudio}>
                Open LED Matrix Studio & Games
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Style filter + Style Cards Grid */}
      <div className="row-between wrap gap-sm">
        <h3 className="section-subtitle">{modeMeta.name} Styles ({filteredStyles.length})</h3>
        <div className="filter-pills">
          {(['All', 'Popular', 'Creative', 'Subtle'] as const).map((tag) => (
            <button
              key={tag}
              className={`filter-pill ${tagFilter === tag ? 'active' : ''}`}
              onClick={() => setTagFilter(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="styles-grid">
        {filteredStyles.map((st) => {
          const isApplied = state.config.mode === selectedMode && activeStyleForMode === st.id;
          const isPreviewing = previewStyle === st.id;
          return (
            <div
              key={st.id}
              className={`style-card ${isApplied ? 'applied' : ''} ${isPreviewing ? 'previewing' : ''}`}
              style={{ '--accent': st.accent } as React.CSSProperties}
            >
              <div className="style-card-top">
                <MatrixCanvas
                  size="sm"
                  brightness={220}
                  animateFrame={(now) =>
                    renderModeStyleSim(
                      selectedMode,
                      st.id,
                      now,
                      state.config,
                      state.pomodoro,
                      state.texts,
                      state.device.weather
                    )
                  }
                />
                <div className="style-card-meta">
                  <div className="style-tag" style={{ color: st.accent }}>{st.tag}</div>
                  <div className="style-name">{st.name}</div>
                  <p className="style-desc">{st.description}</p>
                </div>
              </div>

              <div className="style-card-actions">
                <button
                  className="btn btn-xs"
                  onClick={() => setPreviewStyle(isPreviewing ? null : st.id)}
                >
                  <Eye size={13} /> {isPreviewing ? 'Stop' : 'Preview'}
                </button>
                <button
                  className={`btn btn-xs ${isApplied ? 'btn-success' : 'btn-primary'}`}
                  onClick={() => applyModeAndStyle(selectedMode, st.id)}
                >
                  {isApplied ? <><Check size={13} /> Active</> : 'Apply'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
