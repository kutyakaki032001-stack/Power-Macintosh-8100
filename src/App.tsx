import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, LampDesk, Camera, Power } from 'lucide-react';
import { PowerMacScene, LampLevel } from './components/PowerMacScene';
import { CAMERA_PRESETS, CameraPresetId } from './scene/dimensions';

const LAMP_LEVELS: Array<{ id: LampLevel; label: string }> = [
  { id: 'low', label: 'Dim' },
  { id: 'warm', label: 'Warm' },
  { id: 'bright', label: 'Bright' },
];

export default function App() {
  const [activePreset, setActivePreset] = useState<CameraPresetId>('hero');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [lampLevel, setLampLevel] = useState<LampLevel>('warm');
  const [monitorOn, setMonitorOn] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setControlsCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectPreset = (id: CameraPresetId) => {
    setActivePreset(id);
    setPresetTrigger((n) => n + 1);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050404] select-none">
      {/* Full-viewport 3D scene */}
      <PowerMacScene
        activePreset={activePreset}
        presetTrigger={presetTrigger}
        lampLevel={lampLevel}
        monitorOn={monitorOn}
        onToggleMonitorPower={() => setMonitorOn((prev) => !prev)}
      />

      {/* Minimal Top-Left Title Badge */}
      <header className="pointer-events-none absolute top-5 left-5 z-10">
        <div className="bg-[#12100e]/90 border border-[#3a332b] rounded-lg px-4 py-2.5 shadow-lg">
          <h1
            className="text-base font-medium tracking-tight text-[#efe8db] leading-tight"
            style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.25rem' }}
          >
            Power Macintosh 8100/80AV &amp; M1212
          </h1>
          <p className="text-xs text-[#a59b8b] mt-0.5 whitespace-nowrap">
            1994 Tower · Macintosh Color Display · Click CRT power or drag to orbit
          </p>
        </div>
      </header>

      {/* Collapsible Bottom Inspection Dock (Zero Viewport Occlusion) */}
      <div
        className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-max max-w-[95vw] flex-col items-center transition-transform duration-300 ease-out"
        style={{
          transform: controlsCollapsed
            ? 'translate(-50%, calc(100% - 34px))'
            : 'translate(-50%, 0)',
        }}
      >
        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          aria-expanded={!controlsCollapsed}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-[#161310]/95 border border-[#3d352c] text-xs font-medium text-[#cfc5b4] hover:text-[#f5efe4] hover:border-[#685947] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Control Bar */}
        <nav
          aria-label="Inspection controls"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 px-3 py-2 rounded-xl bg-[#13100d]/95 border border-[#3b332a] shadow-2xl"
        >
          {/* Camera Angles */}
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs text-[#9b9080] mr-0.5 whitespace-nowrap shrink-0">
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View</span>
            </span>
            <div className="flex items-center gap-1 flex-wrap justify-center">
              {CAMERA_PRESETS.map((preset) => {
                const isActive = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    aria-pressed={isActive}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#d4a562] text-[#17120c]'
                        : 'bg-[#1f1a16] text-[#cfc5b4] hover:bg-[#2c251f] hover:text-[#f4ede1]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden lg:block h-5 w-px bg-[#342d25]" aria-hidden="true" />

          {/* CRT Monitor Power Toggle */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMonitorOn((prev) => !prev)}
              aria-pressed={monitorOn}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                monitorOn
                  ? 'bg-[#2c4732] border-[#4f8459] text-[#dff7e4]'
                  : 'bg-[#1d1814] border-[#322b23] text-[#cfc5b4] hover:text-[#f4ede1] hover:border-[#5b4d3e]'
              }`}
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CRT: {monitorOn ? 'On' : 'Off'}</span>
            </button>
          </div>

          {/* Crystal Lamp Brightness */}
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs text-[#9b9080] mr-0.5 whitespace-nowrap shrink-0">
              <LampDesk className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lamp</span>
            </span>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#1d1814] border border-[#322b23]">
              {LAMP_LEVELS.map((lvl) => {
                const isActive = lampLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setLampLevel(lvl.id)}
                    aria-pressed={isActive}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#e3b778] text-[#17120c]'
                        : 'text-[#b8ae9e] hover:text-[#f4ede1]'
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>
    </main>
  );
}
