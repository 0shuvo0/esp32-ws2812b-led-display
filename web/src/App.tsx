import React, { useEffect, useMemo, useState } from 'react';
import { Gamepad2, LayoutDashboard, Palette, Settings, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { ConnStatus, EspClient } from './api';
import { DashboardView } from './components/DashboardView';
import { ModesView } from './components/ModesView';
import { SettingsView } from './components/SettingsView';
import { StudioView } from './components/StudioView';
import { DEFAULT_STATE, FullState } from './types';

type NavTab = 'dashboard' | 'modes' | 'studio' | 'settings';

export const App: React.FC = () => {
  const client = useMemo(() => new EspClient(), []);
  const [state, setState] = useState<FullState>(DEFAULT_STATE);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    client.onState((st, s) => {
      setState(st);
      setStatus(s);
    });
    client.connect();
    return () => client.destroy();
  }, [client]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={19} /> },
    { id: 'modes', label: 'Modes', icon: <Palette size={19} /> },
    { id: 'studio', label: 'Studio', icon: <Gamepad2 size={19} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={19} /> },
  ];

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo"><Sparkles size={18} /></div>
          <div>
            <div className="brand-title">PixelGrid</div>
            <div className="brand-sub">9×11 ESP32 Matrix</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((n) => (
            <button
              key={n.id}
              className={`nav-item ${tab === n.id ? 'active' : ''}`}
              onClick={() => setTab(n.id)}
            >
              {n.icon}
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className={`conn-badge ${status}`}>
            {status === 'connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>
              {status === 'connected'
                ? 'Live ESP32'
                : status === 'connecting'
                ? 'Connecting...'
                : 'Connection Error'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-col">
        {/* Mobile Top Bar */}
        <header className="mobile-topbar">
          <div className="row gap-xs">
            <div className="brand-logo sm"><Sparkles size={15} /></div>
            <strong>PixelGrid 9×11</strong>
          </div>
          <div className={`conn-badge ${status}`}>
            {status === 'connected' ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span>{status === 'connected' ? 'Live' : status === 'connecting' ? 'Connecting' : 'Error'}</span>
          </div>
        </header>

        <main className="content-area">
          {tab === 'dashboard' && (
            <DashboardView
              client={client}
              state={state}
              status={status}
              onNavigate={setTab}
              onToast={showToast}
            />
          )}
          {tab === 'modes' && (
            <ModesView
              client={client}
              state={state}
              onToast={showToast}
              onOpenStudio={() => setTab('studio')}
            />
          )}
          {tab === 'studio' && (
            <StudioView client={client} state={state} onToast={showToast} />
          )}
          {tab === 'settings' && (
            <SettingsView client={client} state={state} status={status} onToast={showToast} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="bottom-nav">
        {navItems.map((n) => (
          <button
            key={n.id}
            className={`bottom-nav-btn ${tab === n.id ? 'active' : ''}`}
            onClick={() => setTab(n.id)}
          >
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
