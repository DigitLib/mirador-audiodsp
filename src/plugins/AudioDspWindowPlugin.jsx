import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MiradorAudioDspEngine } from '../audio/MiradorAudioDspEngine';
import { PRESETS } from '../audio/presets';
import { audioDspReducer } from '../state/reducers';
import translations from '../locales';
import {
  getAudioDspState,
  isAudioDspDialogOpen,
  getAudioDspConfig,
  getSelectedTheme,
} from '../state/selectors';
import {
  toggleDspDialog,
  setDspDialogOpen,
  setDspBypass,
  setDspOutputGain,
  setEqBandGain,
  setDehummerConfig,
  setNoiseGateConfig,
  setFiltersConfig,
  applyDspPreset,
  resetDspState,
} from '../state/actions';

// Global shared singleton of DSP engine across Mirador viewer sessions and windows
const getOrCreateWindowDspEngine = (wId) => {
  if (typeof window === 'undefined') return null;
  if (!window.__MIRADOR_AUDIO_DSP_SHARED_ENGINE__) {
    window.__MIRADOR_AUDIO_DSP_SHARED_ENGINE__ = new MiradorAudioDspEngine();
  }
  return window.__MIRADOR_AUDIO_DSP_SHARED_ENGINE__;
};

/**
 * AudioDspWindowPlugin (Mirador 4 & 3 Plugin)
 * Injects a floating companion pill toolbar and floating DSP rack card (top-right)
 * - Adapts to Mirador's selected theme (light / dark).
 * - Clicking 'DSP' in pill or top bar minimizes/toggles the rack without stopping audio processing.
 * - Features the full-width high-definition spectrum FFT visualizer.
 * - Fully localized via i18next (supports English, Serbian, and any configured locale).
 */
const AudioDspWindowWrapper = (props) => {
  const {
    TargetComponent,
    targetProps,
    windowId: rawWindowId,
    config = {},
    dspState,
    selectedTheme = 'light',
    isDialogOpen: reduxDialogOpen,
    toggleDialog: dispatchToggleDialog,
    setDialogOpen: dispatchSetDialogOpen,
    setBypass,
    setOutputGain,
    setBandGain,
    setDehummer,
    setNoiseGate,
    setFilters,
    applyPreset,
    resetState,
    children,
  } = props;

  const { t: i18nTranslate } = useTranslation();
  const t = props.t || i18nTranslate;

  const windowId = rawWindowId || targetProps?.windowId || 'default-window';
  const [activeTab, setActiveTab] = useState('presets'); // 'eq' | 'dehummer' | 'gate' | 'presets'
  const [isPillVisible, setIsPillVisible] = useState(config.selectable !== false);
  const [localDialogOpen, setLocalDialogOpen] = useState(Boolean(config.visible || config.open));

  const wrapperRef = useRef(null);
  const engineRef = useRef(null);
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const dspStateRef = useRef(dspState);

  // Keep dspStateRef always synchronized with current props
  useEffect(() => {
    dspStateRef.current = dspState;
  }, [dspState]);

  const isDark = selectedTheme === 'dark';

  // If plugin is disabled in config, bypass completely
  if (config.enabled === false) {
    return children || (TargetComponent ? <TargetComponent {...targetProps} {...props} /> : null);
  }

  // Determine open state from Redux or local state
  const isDialogOpen = reduxDialogOpen !== undefined ? reduxDialogOpen : localDialogOpen;
  const isBypassed = Boolean(dspState?.bypass);

  // Toggle open / minimized when clicking DSP pill button (leaves DSP running in background)
  const handleToggleDialog = () => {
    const currentOpen = reduxDialogOpen !== undefined ? reduxDialogOpen : localDialogOpen;
    const nextState = !currentOpen;
    setLocalDialogOpen(nextState);
    if (dispatchSetDialogOpen) {
      dispatchSetDialogOpen(nextState);
    } else if (dispatchToggleDialog) {
      dispatchToggleDialog();
    }
  };

  // Minimize / Hide the DSP Rack dialog (leaves audio DSP active and running in background)
  const handleCloseDialog = () => {
    setLocalDialogOpen(false);
    if (dispatchSetDialogOpen) {
      dispatchSetDialogOpen(false);
    }
  };

  // Synchronize with external topbar button clicks
  useEffect(() => {
    const handleToggleEvent = (e) => {
      const targetWindowId = e?.detail?.windowId;
      if (!targetWindowId || targetWindowId === windowId) {
        setLocalDialogOpen((prev) => {
          const current = reduxDialogOpen !== undefined ? reduxDialogOpen : prev;
          const next = !current;
          if (dispatchSetDialogOpen) {
            dispatchSetDialogOpen(next);
          }
          return next;
        });
      }
    };
    window.addEventListener('mirador-audiodsp-toggle', handleToggleEvent);
    return () => {
      window.removeEventListener('mirador-audiodsp-toggle', handleToggleEvent);
    };
  }, [windowId, reduxDialogOpen, dispatchSetDialogOpen]);

  // Connect DSP engine to window media elements
  useEffect(() => {
    const safeWindowId = windowId || 'default-window';
    const engine = getOrCreateWindowDspEngine(safeWindowId);
    engineRef.current = engine;

    const findMediaElement = () => {
      return (
        wrapperRef.current?.querySelector('video, audio') ||
        document.getElementById(`window-${safeWindowId}`)?.querySelector('video, audio') ||
        document.querySelector(`[data-window-id="${safeWindowId}"] video, [data-window-id="${safeWindowId}"] audio`) ||
        document.querySelector('video, audio')
      );
    };

    const tryAttach = () => {
      const mediaEl = findMediaElement();

      if (mediaEl && engine) {
        engine.attachMediaElement(mediaEl);
        const currentState = dspStateRef.current;
        if (currentState) {
          engine.applyState(currentState);
        }
      }
    };

    tryAttach();

    // Use MutationObserver to catch lazy-loaded or replaced media tags without re-attaching on unrelated DOM changes (e.g. minimizing panel)
    const observer = new MutationObserver(() => {
      const mediaEl = findMediaElement();
      if (mediaEl && mediaEl !== engine.attachedElement) {
        tryAttach();
      }
    });

    if (wrapperRef.current) {
      observer.observe(wrapperRef.current, { childList: true, subtree: true });
    }
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, [windowId]);

  // Sync state to Web Audio engine in background whenever dspState changes
  useEffect(() => {
    const safeWindowId = windowId || 'default-window';
    const engine = engineRef.current || getOrCreateWindowDspEngine(safeWindowId);
    if (engine && dspState) {
      engine.applyState(dspState);
    }
  }, [dspState, windowId]);

  // Real-time Spectrum Visualizer loop
  useEffect(() => {
    if (!isDialogOpen || !canvasRef.current || !engineRef.current?.analyserNode) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = engineRef.current.analyserNode;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Deep cockpit background
      ctx.fillStyle = '#080c14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle horizontal grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let y = 15; y < canvas.height; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      const numBars = 48;
      const barWidth = canvas.width / numBars;
      let x = 0;

      for (let i = 0; i < numBars; i++) {
        const binIndex = Math.floor(Math.pow(i / numBars, 1.35) * (bufferLength * 0.75));
        const val = dataArray[binIndex] || 0;
        const percent = val / 255;
        const barHeight = Math.max(3, percent * (canvas.height - 6));

        if (isBypassed) {
          ctx.fillStyle = '#475569';
        } else {
          // Vibrant cyan-to-magenta spectral gradient
          const hue = 195 + (i / numBars) * 110;
          ctx.fillStyle = `hsl(${hue}, 92%, ${52 + percent * 20}%)`;
        }

        ctx.fillRect(x, canvas.height - barHeight, barWidth - 1.5, barHeight);
        x += barWidth;
      }
    };

    draw();

    return () => {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, [isDialogOpen, isBypassed, activeTab]);

  const bands = dspState?.eqBands || [];

  // Theme color tokens
  const themeStyles = {
    pillBg: isDark ? 'rgba(30, 41, 59, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    pillBorder: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(203, 213, 225, 0.9)',
    pillText: isDark ? '#f8fafc' : '#334155',
    pillActiveBtnBg: isDark ? '#0284c7' : '#0284c7',
    pillActiveBtnText: '#ffffff',
    pillTabActiveBg: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
    pillTabActiveColor: isDark ? '#38bdf8' : '#0f172a',
    pillTabInactiveColor: isDark ? '#94a3b8' : '#64748b',

    cardBg: isDark ? 'rgba(15, 23, 42, 0.96)' : '#ffffff',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(226, 232, 240, 0.9)',
    cardShadow: isDark
      ? '0 20px 35px -5px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08)'
      : '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
    cardTitle: isDark ? '#f8fafc' : '#0f172a',
    cardSubtext: isDark ? '#94a3b8' : '#64748b',

    tabContainerBg: isDark ? 'rgba(0, 0, 0, 0.35)' : '#f1f5f9',
    tabActiveBg: isDark ? '#1e293b' : '#ffffff',
    tabActiveColor: isDark ? '#38bdf8' : '#0f172a',
    tabActiveShadow: isDark ? '0 1px 3px rgba(0,0,0,0.4)' : '0 1px 3px rgba(0,0,0,0.1)',
    tabInactiveColor: isDark ? '#94a3b8' : '#64748b',

    itemCardBg: isDark ? 'rgba(255, 255, 255, 0.03)' : '#ffffff',
    itemCardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
    itemCardSelectedBg: isDark ? 'rgba(2, 132, 199, 0.2)' : '#f0f9ff',
    itemCardSelectedBorder: isDark ? '#38bdf8' : '#0284c7',

    resetBtnBg: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9',
    resetBtnBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : '#cbd5e1',
    resetBtnText: isDark ? '#cbd5e1' : '#475569',
  };

  return (
    <div
      ref={wrapperRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
      }}
    >
      {children || (TargetComponent && <TargetComponent {...targetProps} {...props} />)}

      {/* Floating Companion Pill (Top-Right) */}
      {isPillVisible && (
        <div
          id={`mirador-audiodsp-pill-${windowId}`}
          className="mirador-floating-pill-toolbar"
          style={{
            position: 'absolute',
            top: '12px',
            right: '14px',
            zIndex: 30,
            background: themeStyles.pillBg,
            backdropFilter: 'blur(8px)',
            borderRadius: '9999px',
            boxShadow: '0 4px 14px -1px rgba(0, 0, 0, 0.16), 0 2px 6px -1px rgba(0, 0, 0, 0.1)',
            border: `1px solid ${themeStyles.pillBorder}`,
            display: 'flex',
            alignItems: 'center',
            padding: '3px 4px',
            gap: '2px',
            userSelect: 'none',
          }}
        >
          {/* Main DSP Toggle / Minimize Pill Button */}
          <button
            type="button"
            title={isDialogOpen ? t('audioDsp.minimizeTooltip', 'Minimize DSP Rack (Audio DSP remains active)') : t('audioDsp.openTooltip', 'Open Audio DSP Equalizer & Filters')}
            onClick={handleToggleDialog}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '30px',
              padding: '0 10px',
              borderRadius: '9999px',
              border: 'none',
              background: isDialogOpen ? themeStyles.pillActiveBtnBg : 'transparent',
              color: isDialogOpen ? themeStyles.pillActiveBtnText : themeStyles.pillText,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '12px',
              transition: 'all 0.15s ease',
              gap: '6px',
            }}
          >
            {/* Sliders Icon */}
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="4" y1="21" x2="4" y2="14" />
              <line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" />
              <line x1="20" y1="12" x2="20" y2="3" />
              <line x1="1" y1="14" x2="7" y2="14" />
              <line x1="9" y1="8" x2="15" y2="8" />
              <line x1="17" y1="16" x2="23" y2="16" />
            </svg>
            <span>DSP</span>
          </button>

          {/* Quick Tab Selectors */}
          <button
            type="button"
            title={t('audioDsp.eqTooltip', '10-Band Graphic Equalizer')}
            onClick={() => {
              if (!isDialogOpen) handleToggleDialog();
              setActiveTab('eq');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '9999px',
              border: 'none',
              background: isDialogOpen && activeTab === 'eq' ? themeStyles.pillTabActiveBg : 'transparent',
              color: isDialogOpen && activeTab === 'eq' ? themeStyles.pillTabActiveColor : themeStyles.pillTabInactiveColor,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </button>

          <button
            type="button"
            title={t('audioDsp.dehummerTooltip', '50Hz/60Hz De-Hummer')}
            onClick={() => {
              if (!isDialogOpen) handleToggleDialog();
              setActiveTab('dehummer');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '9999px',
              border: 'none',
              background: isDialogOpen && activeTab === 'dehummer' ? themeStyles.pillTabActiveBg : 'transparent',
              color: isDialogOpen && activeTab === 'dehummer' ? themeStyles.pillTabActiveColor : themeStyles.pillTabInactiveColor,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
          </button>

          <button
            type="button"
            title={t('audioDsp.gateTooltip', 'Dynamic Spectral Noise Gate')}
            onClick={() => {
              if (!isDialogOpen) handleToggleDialog();
              setActiveTab('gate');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '9999px',
              border: 'none',
              background: isDialogOpen && activeTab === 'gate' ? themeStyles.pillTabActiveBg : 'transparent',
              color: isDialogOpen && activeTab === 'gate' ? themeStyles.pillTabActiveColor : themeStyles.pillTabInactiveColor,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </button>

          <button
            type="button"
            title={t('audioDsp.presetsTooltip', 'Archival Presets')}
            onClick={() => {
              if (!isDialogOpen) handleToggleDialog();
              setActiveTab('presets');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '9999px',
              border: 'none',
              background: isDialogOpen && activeTab === 'presets' ? themeStyles.pillTabActiveBg : 'transparent',
              color: isDialogOpen && activeTab === 'presets' ? themeStyles.pillTabActiveColor : themeStyles.pillTabInactiveColor,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
            </svg>
          </button>

          {/* Minimize / Close Pill Button (✕) */}
          <button
            type="button"
            title={isDialogOpen ? t('audioDsp.minimizeTooltip', 'Minimize DSP Rack (Audio DSP remains active)') : t('audioDsp.openTooltip', 'Open DSP Rack')}
            onClick={isDialogOpen ? handleCloseDialog : handleToggleDialog}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '26px',
              height: '26px',
              borderRadius: '9999px',
              border: 'none',
              background: 'transparent',
              color: themeStyles.pillTabInactiveColor,
              cursor: 'pointer',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {/* Floating DSP Rack Card in Top-Right Position */}
      {isDialogOpen && (
        <div
          id={`mirador-audiodsp-dialog-${windowId}`}
          className="mirador-audiodsp-floating-card"
          style={{
            position: 'absolute',
            top: '50px',
            right: '14px',
            width: '420px',
            maxWidth: 'calc(100% - 28px)',
            maxHeight: 'calc(100% - 68px)',
            overflowY: 'auto',
            background: themeStyles.cardBg,
            backdropFilter: 'blur(12px)',
            color: themeStyles.cardTitle,
            borderRadius: '12px',
            boxShadow: themeStyles.cardShadow,
            border: `1px solid ${themeStyles.cardBorder}`,
            zIndex: 28,
            padding: '14px 16px',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            userSelect: 'none',
          }}
        >
          {/* Header Bar: Title with Green/Red status dot on left, Active/Bypass badge + Reset on right */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
              paddingBottom: '6px',
            }}
          >
            {/* Title & Green Light LED indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: !isBypassed ? '#22c55e' : '#ef4444',
                  boxShadow: !isBypassed ? '0 0 8px #22c55e' : 'none',
                  display: 'inline-block',
                }}
              />
              <span style={{ fontSize: '14px', fontWeight: 600, color: themeStyles.cardTitle }}>
                {t('audioDsp.rackTitle', 'Web Audio DSP Rack')}
              </span>
            </div>

            {/* Active / Bypass Badge, Reset button, and Minimize button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {/* Active / Bypass Badge Button */}
              <button
                type="button"
                title={!isBypassed ? t('audioDsp.activeTooltip', 'DSP is active. Click to bypass/deactivate.') : t('audioDsp.bypassTooltip', 'DSP is bypassed. Click to activate.')}
                onClick={() => setBypass(!isBypassed)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  border: !isBypassed
                    ? isDark ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid #86efac'
                    : isDark ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid #fca5a5',
                  background: !isBypassed
                    ? isDark ? 'rgba(34, 197, 94, 0.15)' : '#f0fdf4'
                    : isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2',
                  color: !isBypassed
                    ? isDark ? '#86efac' : '#16a34a'
                    : isDark ? '#fca5a5' : '#dc2626',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {!isBypassed ? t('audioDsp.active', 'Active') : t('audioDsp.bypass', 'Bypass')}
              </button>

              {/* Reset Flat Button */}
              <button
                type="button"
                title={t('audioDsp.resetTooltip', 'Reset all EQ bands, filters, de-hummer, and noise gate to flat')}
                onClick={resetState}
                style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  border: `1px solid ${themeStyles.resetBtnBorder}`,
                  background: themeStyles.resetBtnBg,
                  color: themeStyles.resetBtnText,
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {t('audioDsp.reset', 'Reset')}
              </button>

              {/* Minimize / Close Rack Button */}
              <button
                type="button"
                title={t('audioDsp.minimizeTooltip', 'Minimize DSP Rack (Audio DSP remains active)')}
                onClick={handleCloseDialog}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '6px',
                  border: `1px solid ${themeStyles.resetBtnBorder}`,
                  background: themeStyles.resetBtnBg,
                  color: themeStyles.resetBtnText,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          {/* Segmented Tab Navigation */}
          {(() => {
            const isEqActive = Boolean(dspState?.eqBands?.some((b) => b.gain !== 0) || (dspState?.outputGain && dspState?.outputGain !== 0));
            const isDehummerActive = Boolean(dspState?.dehummer?.enabled);
            const isGateActive = Boolean(dspState?.noiseGate?.enabled);
            const isCustom = dspState?.activePresetId === 'custom';

            const tabs = [
              { id: 'eq', label: t('audioDsp.tabEq', '10-Band EQ'), hasActive: isEqActive },
              { id: 'dehummer', label: t('audioDsp.tabDehummer', 'De-Hummer'), hasActive: isDehummerActive },
              { id: 'gate', label: t('audioDsp.tabGate', 'Noise Gate'), hasActive: isGateActive },
              { id: 'presets', label: isCustom ? t('audioDsp.tabPresetsCustom', 'Presets (Custom)') : t('audioDsp.tabPresets', 'Presets'), hasActive: Boolean(dspState?.activePresetId) },
            ];

            return (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '2px',
                  background: themeStyles.tabContainerBg,
                  padding: '3px',
                  borderRadius: '8px',
                  marginBottom: '12px',
                }}
              >
                {tabs.map((tab) => {
                  const isTabActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      style={{
                        padding: '5px 2px',
                        borderRadius: '6px',
                        border: 'none',
                        background: isTabActive ? themeStyles.tabActiveBg : 'transparent',
                        color: isTabActive ? themeStyles.tabActiveColor : themeStyles.tabInactiveColor,
                        boxShadow: isTabActive ? themeStyles.tabActiveShadow : 'none',
                        fontSize: '11px',
                        fontWeight: isTabActive ? 600 : 500,
                        textAlign: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                      }}
                    >
                      {tab.hasActive && (
                        <span
                          style={{
                            width: '5px',
                            height: '5px',
                            borderRadius: '50%',
                            background: !isBypassed ? '#22c55e' : '#94a3b8',
                            display: 'inline-block',
                          }}
                        />
                      )}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* REAL-TIME SPECTRUM FFT Analyzer Card (Full Width) */}
          <div
            style={{
              background: '#080c14',
              borderRadius: '8px',
              padding: '8px 10px 6px 10px',
              marginBottom: '12px',
              border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #0f172a',
              boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.5)',
            }}
          >
            {/* Spectrum Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '6px',
                fontFamily: 'monospace',
                fontSize: '9px',
                letterSpacing: '0.05em',
              }}
            >
              <span style={{ color: '#38bdf8', fontWeight: 600 }}>{t('audioDsp.spectrumTitle', 'REAL-TIME SPECTRUM FFT')}</span>
              <span style={{ color: !isBypassed ? '#4ade80' : '#94a3b8', fontWeight: 600 }}>
                {!isBypassed ? t('audioDsp.spectrumProcessed', 'PROCESSED (WET)') : t('audioDsp.spectrumBypass', 'BYPASS (DRY)')}
              </span>
            </div>

            {/* Canvas Visualizer */}
            <canvas
              ref={canvasRef}
              width={390}
              height={74}
              style={{ width: '100%', height: '74px', display: 'block', borderRadius: '4px' }}
            />
          </div>

          {/* TAB 1: 10-Band Graphic Equalizer */}
          {activeTab === 'eq' && (
            <div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(10, 1fr)',
                  gap: '3px',
                  background: isDark ? 'rgba(0, 0, 0, 0.3)' : '#f8fafc',
                  padding: '10px 4px 6px 4px',
                  borderRadius: '8px',
                  border: `1px solid ${themeStyles.cardBorder}`,
                  height: '125px',
                  alignItems: 'flex-end',
                }}
              >
                {bands.map((band, idx) => (
                  <div
                    key={band.id || idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      height: '100%',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ fontSize: '9px', color: band.gain !== 0 ? '#0284c7' : themeStyles.cardSubtext, fontWeight: 600 }}>
                      {band.gain > 0 ? `+${band.gain}` : band.gain}
                    </span>
                    <input
                      type="range"
                      min="-12"
                      max="12"
                      step="0.5"
                      value={band.gain}
                      onChange={(e) => setBandGain(band.id || `b${idx + 1}`, parseFloat(e.target.value))}
                      style={{
                        writingMode: 'vertical-lr',
                        direction: 'rtl',
                        height: '70px',
                        width: '14px',
                        cursor: 'pointer',
                        accentColor: '#0284c7',
                      }}
                    />
                    <span style={{ fontSize: '8px', color: themeStyles.cardSubtext }}>
                      {band.frequency >= 1000 ? `${band.frequency / 1000}k` : band.frequency}
                    </span>
                  </div>
                ))}
              </div>

              {/* Master Output Gain & Filters */}
              {(() => {
                const isHpActive = Boolean(dspState?.filters?.highpassEnabled ?? (dspState?.filters?.highpassFreq > 20));
                const isLpActive = Boolean(dspState?.filters?.lowpassEnabled ?? (dspState?.filters?.lowpassFreq < 20000));

                return (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', alignItems: 'center' }}>
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '11px', color: themeStyles.cardSubtext }}>{t('audioDsp.gainLabel', 'Gain:')}</span>
                      <input
                        type="range"
                        min="-18"
                        max="12"
                        step="0.5"
                        value={dspState?.outputGain || 0}
                        onChange={(e) => setOutputGain(parseFloat(e.target.value))}
                        style={{ flex: 1, accentColor: '#0284c7' }}
                      />
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#0284c7', minWidth: '40px', textAlign: 'right' }}>
                        {dspState?.outputGain > 0 ? `+${dspState.outputGain}` : dspState?.outputGain || 0} dB
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        type="button"
                        onClick={() =>
                          setFilters({
                            ...dspState?.filters,
                            highpassEnabled: !isHpActive,
                            highpassFreq: !isHpActive ? 80 : 10,
                          })
                        }
                        style={{
                          padding: '4px 7px',
                          borderRadius: '4px',
                          border: `1px solid ${isHpActive ? '#0284c7' : themeStyles.resetBtnBorder}`,
                          background: isHpActive ? '#0284c7' : themeStyles.resetBtnBg,
                          color: isHpActive ? '#ffffff' : themeStyles.cardTitle,
                          fontSize: '10px',
                          fontWeight: 500,
                          cursor: 'pointer',
                        }}
                      >
                        {t('audioDsp.lowCut80', 'Low-Cut 80Hz')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFilters({
                            ...dspState?.filters,
                            lowpassEnabled: !isLpActive,
                            lowpassFreq: !isLpActive ? 12000 : 22000,
                          })
                        }
                        style={{
                          padding: '4px 7px',
                          borderRadius: '4px',
                          border: `1px solid ${isLpActive ? '#0284c7' : themeStyles.resetBtnBorder}`,
                          background: isLpActive ? '#0284c7' : themeStyles.resetBtnBg,
                          color: isLpActive ? '#ffffff' : themeStyles.cardTitle,
                          fontSize: '10px',
                          fontWeight: 500,
                          cursor: 'pointer',
                        }}
                      >
                        {t('audioDsp.highCut12', 'High-Cut 12kHz')}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: 50Hz/60Hz De-Hummer */}
          {activeTab === 'dehummer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  background: themeStyles.itemCardBg,
                  borderRadius: '8px',
                  border: `1px solid ${themeStyles.itemCardBorder}`,
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: themeStyles.cardTitle }}>{t('audioDsp.dehummerTitle', 'Mains Hum Notch Filter')}</div>
                  <div style={{ fontSize: '10px', color: themeStyles.cardSubtext, marginTop: '2px' }}>
                    {t('audioDsp.dehummerSubtitle', 'Removes 50Hz/60Hz power line hum + harmonics')}
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '11px', color: '#0284c7', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={dspState?.dehummer?.enabled || false}
                    onChange={(e) => setDehummer({ ...dspState?.dehummer, enabled: e.target.checked })}
                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#0284c7' }}
                  />
                  <span>{t('audioDsp.enable', 'Enable')}</span>
                </label>
              </div>

              {dspState?.dehummer?.enabled && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setDehummer({ ...dspState.dehummer, baseFreq: 50 })}
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: '6px',
                      border: dspState.dehummer.baseFreq === 50 ? '1.5px solid #0284c7' : `1px solid ${themeStyles.itemCardBorder}`,
                      background: dspState.dehummer.baseFreq === 50 ? themeStyles.itemCardSelectedBg : themeStyles.itemCardBg,
                      color: dspState.dehummer.baseFreq === 50 ? '#0284c7' : themeStyles.cardTitle,
                      fontWeight: 600,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    {t('audioDsp.dehummer50', '50 Hz (Europe / Asia)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDehummer({ ...dspState.dehummer, baseFreq: 60 })}
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: '6px',
                      border: dspState.dehummer.baseFreq === 60 ? '1.5px solid #0284c7' : `1px solid ${themeStyles.itemCardBorder}`,
                      background: dspState.dehummer.baseFreq === 60 ? themeStyles.itemCardSelectedBg : themeStyles.itemCardBg,
                      color: dspState.dehummer.baseFreq === 60 ? '#0284c7' : themeStyles.cardTitle,
                      fontWeight: 600,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    {t('audioDsp.dehummer60', '60 Hz (North America)')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Noise Gate */}
          {activeTab === 'gate' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  background: themeStyles.itemCardBg,
                  borderRadius: '8px',
                  border: `1px solid ${themeStyles.itemCardBorder}`,
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: themeStyles.cardTitle }}>{t('audioDsp.gateTitle', 'Spectral Noise Gate')}</div>
                  <div style={{ fontSize: '10px', color: themeStyles.cardSubtext, marginTop: '2px' }}>
                    {t('audioDsp.gateSubtitle', 'Attenuates tape hiss & noise during silent passages')}
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '11px', color: '#0284c7', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={dspState?.noiseGate?.enabled || false}
                    onChange={(e) => setNoiseGate({ ...dspState?.noiseGate, enabled: e.target.checked })}
                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#0284c7' }}
                  />
                  <span>{t('audioDsp.enable', 'Enable')}</span>
                </label>
              </div>

              {dspState?.noiseGate?.enabled && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    background: themeStyles.itemCardBg,
                    borderRadius: '8px',
                    border: `1px solid ${themeStyles.itemCardBorder}`,
                  }}
                >
                  <span style={{ fontSize: '11px', color: themeStyles.cardSubtext, minWidth: '65px' }}>{t('audioDsp.thresholdLabel', 'Threshold:')}</span>
                  <input
                    type="range"
                    min="-60"
                    max="-20"
                    value={dspState.noiseGate.threshold}
                    onChange={(e) => setNoiseGate({ ...dspState.noiseGate, threshold: parseFloat(e.target.value) })}
                    style={{ flex: 1, accentColor: '#0284c7' }}
                  />
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#0284c7', minWidth: '45px', textAlign: 'right' }}>
                    {dspState.noiseGate.threshold} dB
                  </span>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Presets */}
          {activeTab === 'presets' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
              {dspState?.activePresetId === 'custom' && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: `1.5px solid #0284c7`,
                    background: isDark ? 'rgba(2, 132, 199, 0.15)' : '#e0f2fe',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#0284c7' }}>
                      {t('audioDsp.customPresetTitle', 'Custom Audio Profile (Active)')}
                    </div>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 600,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: '#0284c7',
                        color: '#ffffff',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {t('audioDsp.active', 'Active')}
                    </span>
                  </div>
                  <div style={{ fontSize: '10px', color: themeStyles.cardSubtext, marginTop: '3px', lineHeight: 1.35 }}>
                    {t('audioDsp.customPresetSubtitle', 'Your custom 10-band EQ, gain, and filter settings are active and running in real time across all tabs.')}
                  </div>
                </div>
              )}

              {PRESETS.map((p) => {
                const isSelected = dspState?.activePresetId === p.id;
                const presetName = t(`audioDsp.preset_${p.id}_name`, p.name);
                const presetDesc = t(`audioDsp.preset_${p.id}_desc`, p.description);

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id, p.state)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: isSelected
                        ? `1.5px solid ${themeStyles.itemCardSelectedBorder}`
                        : `1px solid ${themeStyles.itemCardBorder}`,
                      background: isSelected ? themeStyles.itemCardSelectedBg : themeStyles.itemCardBg,
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: isSelected ? '#0284c7' : themeStyles.cardTitle,
                      }}
                    >
                      {presetName}
                    </div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: themeStyles.cardSubtext,
                        marginTop: '3px',
                        lineHeight: 1.35,
                      }}
                    >
                      {presetDesc}
                    </div>
                  </button>
                );
              })}

              <div
                style={{
                  fontSize: '9.5px',
                  color: themeStyles.cardSubtext,
                  textAlign: 'center',
                  padding: '4px 0 2px 0',
                  opacity: 0.8,
                }}
              >
                {t('audioDsp.presetsNote', 'All modules (EQ, De-Hummer, Gate) run simultaneously in series.')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const mapStateToProps = (state, ownProps = {}) => {
  const windowId = ownProps.windowId || ownProps.targetProps?.windowId;
  return {
    windowId,
    config: getAudioDspConfig(state, { windowId }),
    dspState: getAudioDspState(state, { windowId }),
    selectedTheme: getSelectedTheme(state),
    isDialogOpen: isAudioDspDialogOpen(state, { windowId }),
  };
};

const mapDispatchToProps = (dispatch, ownProps = {}) => {
  const windowId = ownProps.windowId || ownProps.targetProps?.windowId;
  return {
    toggleDialog: () => dispatch(toggleDspDialog(windowId)),
    setDialogOpen: (open) => dispatch(setDspDialogOpen(windowId, open)),
    setBypass: (bypass) => dispatch(setDspBypass(windowId, bypass)),
    setOutputGain: (gain) => dispatch(setDspOutputGain(windowId, gain)),
    setBandGain: (bandId, gain) => dispatch(setEqBandGain(windowId, bandId, gain)),
    setDehummer: (config) => dispatch(setDehummerConfig(windowId, config)),
    setNoiseGate: (config) => dispatch(setNoiseGateConfig(windowId, config)),
    setFilters: (config) => dispatch(setFiltersConfig(windowId, config)),
    applyPreset: (presetId, presetState) => dispatch(applyDspPreset(windowId, presetId, presetState)),
    resetState: () => dispatch(resetDspState(windowId)),
  };
};

export default {
  target: 'PrimaryWindow',
  mode: 'wrap',
  name: 'AudioDspWindowPlugin',
  component: AudioDspWindowWrapper,
  mapStateToProps,
  mapDispatchToProps,
  reducers: {
    audioDsp: audioDspReducer,
  },
  config: {
    translations,
  },
};
