export enum DisplayMode {
  ART = 0,
  AUDIO = 1,
  CLOCK = 2,
  POMODORO = 3,
  TEXT = 4,
  CUSTOM = 5,
}

export interface AppConfig {
  brightness: number;
  mode: DisplayMode;
  styles: number[];
  loopStyles: boolean[];
  randomMode: boolean;
  artSpeed: number;
  audioGain: number;
  clock24h: boolean;
  gmtOffsetMin: number;
  weatherCity: string;
  weatherLat: number;
  weatherLon: number;
  pomoWorkMin: number;
  pomoBreakSec: number;
  textSpeed: number;
  textColor1: number;
  textColor2: number;
  activeTextIdx: number;
  buzzerEnabled: boolean;
  ditherEnabled: boolean;
  powerOn: boolean;
  scheduleEnabled: boolean;
  scheduleOnMin: number;
  scheduleOffMin: number;
}

export interface WeatherInfo {
  valid: boolean;
  tempC: number;
  cond: number;
  label: string;
}

export interface DhtInfo {
  valid: boolean;
  tempC: number;
  humidity: number;
}

export interface DeviceInfo {
  hostname: string;
  ip: string;
  rssi: number;
  wifiConnected: boolean;
  timeSynced: boolean;
  localTime: string;
  uptimeMs: number;
  customStreaming: boolean;
  weather: WeatherInfo;
  dht?: DhtInfo;
}

export interface PomodoroState {
  phase: 0 | 1; // 0 = WORK, 1 = BREAK
  running: boolean;
  remainingMs: number;
  totalMs: number;
  completedSessions: number;
}

export interface TextItem {
  line1: string;
  line2: string;
}

export interface FullState {
  device: DeviceInfo;
  dirty: boolean;
  config: AppConfig;
  savedConfig: AppConfig;
  pomodoro: PomodoroState;
  texts: TextItem[];
}

export interface StyleMeta {
  id: number;
  name: string;
  tag: 'Popular' | 'Creative' | 'Subtle';
  description: string;
  accent: string;
}

export interface ModeMeta {
  id: DisplayMode;
  key: string;
  name: string;
  shortName: string;
  description: string;
  accent: string;
  styles: StyleMeta[];
}

export const MODES_META: ModeMeta[] = [
  {
    id: DisplayMode.ART,
    key: 'art',
    name: 'Animated Art',
    shortName: 'Art',
    description: '19 procedural & pixel art visuals from vibrant neon to calm ambient.',
    accent: '#ff4ecd',
    styles: [
      { id: 0, name: 'Rainbow Plasma', tag: 'Popular', description: 'Fluid trigonometric HSV wave interference.', accent: '#ff4ecd' },
      { id: 1, name: 'Matrix Rain', tag: 'Popular', description: 'Cascading digital emerald phosphor trails.', accent: '#00ff66' },
      { id: 2, name: 'Lava Lamp', tag: 'Popular', description: 'Smooth metaball blobs drifting in warm magma.', accent: '#ff3b82' },
      { id: 3, name: 'Synthwave Sunset', tag: 'Popular', description: 'Retro striped sun over shimmering neon waves.', accent: '#ff9e00' },
      { id: 4, name: 'Kaleidoscope', tag: 'Creative', description: '4-way mirrored radial mandala symmetry.', accent: '#c084fc' },
      { id: 5, name: 'Portal Vortex', tag: 'Creative', description: 'Swirling logarithmic spiral neon tunnel.', accent: '#22d3ee' },
      { id: 6, name: 'Cosmic Atom', tag: 'Creative', description: 'Glowing core with tilted orbital electrons.', accent: '#facc15' },
      { id: 7, name: 'Zen Ripple', tag: 'Subtle', description: 'Meditative warm-amber & seafoam ripples.', accent: '#34d399' },
      { id: 8, name: 'Space Invader', tag: 'Creative', description: 'Classic 2-frame pixel alien marching & bobbing.', accent: '#4ade80' },
      { id: 9, name: 'Pixel Heart', tag: 'Popular', description: 'Warm pulsing ruby pixel heart.', accent: '#fb7185' },
      { id: 10, name: 'Pac-Man', tag: 'Creative', description: 'Chomping across golden power pellets.', accent: '#fde047' },
      { id: 11, name: 'Arcade Ghost', tag: 'Creative', description: 'Wavy ghost cycling classic neon colors.', accent: '#38bdf8' },
      { id: 12, name: 'Pixel Rocket', tag: 'Creative', description: 'Blasting off with flickering thruster flame.', accent: '#f97316' },
      { id: 13, name: 'Power-Up Mushroom', tag: 'Creative', description: 'Bouncing retro 1-Up pixel mushroom.', accent: '#ef4444' },
      { id: 14, name: 'Neon Metaballs', tag: 'Creative', description: 'Additive RGB energy orbs mixing colors.', accent: '#fb7185' },
      { id: 15, name: 'Prism Waves', tag: 'Popular', description: 'Full-matrix diagonal rainbow interference waves.', accent: '#f472b6' },
      { id: 16, name: 'Supernova', tag: 'Popular', description: 'Radial neon shockwaves & 5-arm starburst.', accent: '#facc15' },
      { id: 17, name: 'Cyber Grid', tag: 'Creative', description: 'Full-LED neon synth grid with traveling pulses.', accent: '#22d3ee' },
      { id: 18, name: 'Pixel Emojis', tag: 'Creative', description: 'Cool Shades, Heart-Eyes, Alien, Wink & Flame.', accent: '#fb923c' },
    ],
  },
  {
    id: DisplayMode.AUDIO,
    key: 'audio',
    name: 'Audio Visualizer',
    shortName: 'Audio',
    description: 'Real-time 9-band FFT microphone reactive light shows.',
    accent: '#00e5ff',
    styles: [
      { id: 0, name: 'Neon Spectrum', tag: 'Popular', description: 'Smooth center-peaked 9-band bars with soft peak hold.', accent: '#00e5ff' },
      { id: 1, name: 'Sonic Plasma', tag: 'Creative', description: 'Full-matrix rainbow plasma flowing & swelling to music.', accent: '#ff4ecd' },
      { id: 2, name: 'Audio Lava', tag: 'Creative', description: 'Organic glowing lava blobs expanding with bass & volume.', accent: '#ff6b00' },
      { id: 3, name: 'Pulse Nebula', tag: 'Subtle', description: 'Swirling cosmic aurora breathing outward with sound.', accent: '#a855f7' },
    ],
  },
  {
    id: DisplayMode.CLOCK,
    key: 'clock',
    name: 'Digital Clock',
    shortName: 'Clock',
    description: 'NTP internet time with live Open-Meteo weather integration.',
    accent: '#38bdf8',
    styles: [
      { id: 0, name: 'Room Climate Split', tag: 'Popular', description: 'Cycles clock, DHT22 room temp & humidity.', accent: '#2dd4bf' },
      { id: 1, name: 'Aurora Digits', tag: 'Creative', description: 'Dreamy flowing northern lights behind luminous digits.', accent: '#34d399' },
      { id: 2, name: 'Nebula Pulse', tag: 'Creative', description: 'Mesmerizing radial cosmic waves with glowing seconds.', accent: '#c084fc' },
    ],
  },
  {
    id: DisplayMode.POMODORO,
    key: 'pomodoro',
    name: 'Pomodoro Timer',
    shortName: 'Timer',
    description: 'Focus & rest sessions with GPIO4 touch & buzzer melodies.',
    accent: '#fb7185',
    styles: [
      { id: 0, name: 'Pixel Hourglass', tag: 'Creative', description: 'Animated sand grains falling grain-by-grain.', accent: '#fbbf24' },
      { id: 1, name: 'Countdown Digits', tag: 'Popular', description: 'MM over SS digital countdown display.', accent: '#fb7185' },
      { id: 2, name: 'Perimeter Ring', tag: 'Creative', description: '36-LED outer border draining clockwise.', accent: '#f97316' },
      { id: 3, name: 'Zen Focus Glow', tag: 'Subtle', description: 'Calm non-distracting breathing focus aura.', accent: '#818cf8' },
    ],
  },
  {
    id: DisplayMode.TEXT,
    key: 'text',
    name: 'Text Display',
    shortName: 'Text',
    description: '2-line horizontal marquee (1px gap) or 2-char vertical marquee.',
    accent: '#facc15',
    styles: [
      { id: 0, name: '2-Line Rainbow', tag: 'Popular', description: 'Top & bottom lines with 1-row gap in rainbow.', accent: '#facc15' },
      { id: 1, name: '2-Line Dual Tone', tag: 'Popular', description: 'Custom dual-color 2-line horizontal marquee.', accent: '#00e5ff' },
      { id: 2, name: '2-Char Vertical', tag: 'Creative', description: 'Bold 2 characters side-by-side scrolling up.', accent: '#f472b6' },
      { id: 3, name: '2-Char Plasma', tag: 'Creative', description: 'Vertical 2-char marquee over glowing plasma.', accent: '#a855f7' },
      { id: 4, name: 'Giant 5×7 Banner', tag: 'Popular', description: 'Extra-tall high-visibility single-line scroll.', accent: '#fb923c' },
      { id: 5, name: 'Subtle Warm Ticker', tag: 'Subtle', description: 'Soft warm-white & amber 2-line scroll.', accent: '#fcd34d' },
    ],
  },
  {
    id: DisplayMode.CUSTOM,
    key: 'custom',
    name: 'Custom Studio',
    shortName: 'Custom',
    description: 'Real-time WiFi pixel stream for games, animations, images & cam.',
    accent: '#4ade80',
    styles: [
      { id: 0, name: 'Stream / Radar', tag: 'Popular', description: 'Displays live WiFi stream or cyan radar idle.', accent: '#00e5ff' },
      { id: 1, name: 'Calibration Grid', tag: 'Subtle', description: 'Corner & center alignment test pattern.', accent: '#4ade80' },
      { id: 2, name: 'Solid Canvas', tag: 'Subtle', description: 'Ambient solid color wash from accent color.', accent: '#c084fc' },
    ],
  },
];

export const DEFAULT_CONFIG: AppConfig = {
  brightness: 48,
  mode: DisplayMode.ART,
  styles: [0, 0, 0, 0, 0, 0],
  loopStyles: [false, false, false, false, false, false],
  randomMode: false,
  artSpeed: 55,
  audioGain: 100,
  clock24h: true,
  gmtOffsetMin: 360,
  weatherCity: 'Dhaka',
  weatherLat: 23.8103,
  weatherLon: 90.4125,
  pomoWorkMin: 25,
  pomoBreakSec: 300,
  textSpeed: 55,
  textColor1: 0x00e5ff,
  textColor2: 0xff2e93,
  activeTextIdx: 0,
  buzzerEnabled: true,
  ditherEnabled: true,
  powerOn: true,
  scheduleEnabled: false,
  scheduleOnMin: 420,
  scheduleOffMin: 1320,
};

export const DEFAULT_STATE: FullState = {
  device: {
    hostname: 'esp32display.local',
    ip: '192.168.1.42',
    rssi: -54,
    wifiConnected: true,
    timeSynced: true,
    localTime: '12:00:00',
    uptimeMs: 0,
    customStreaming: false,
    weather: { valid: true, tempC: 28, cond: 1, label: 'CLR' },
  },
  dirty: false,
  config: { ...DEFAULT_CONFIG, styles: [...DEFAULT_CONFIG.styles] },
  savedConfig: { ...DEFAULT_CONFIG, styles: [...DEFAULT_CONFIG.styles] },
  pomodoro: {
    phase: 0,
    running: false,
    remainingMs: 25 * 60000,
    totalMs: 25 * 60000,
    completedSessions: 0,
  },
  texts: [
    { line1: 'HELLO', line2: 'WORLD' },
    { line1: 'BUILD', line2: 'CREATE' },
    { line1: 'ESP32', line2: 'MATRIX' },
  ],
};
