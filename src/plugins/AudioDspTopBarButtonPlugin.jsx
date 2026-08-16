import React from 'react';
import { useTranslation } from 'react-i18next';
import { toggleDspDialog } from '../state/actions';
import {
  isAudioDspDialogOpen,
  getAudioDspConfig,
  getAudioDspState,
  getSelectedTheme,
} from '../state/selectors';
import { audioDspReducer } from '../state/reducers';
import translations from '../locales';

// Minimal TopBar button icon component
const AudioDspButton = (props) => {
  const { isDialogOpen, toggleDialog, windowId, config = {}, dspState, selectedTheme = 'light' } = props;
  const { t: i18nTranslate } = useTranslation();
  const t = props.t || i18nTranslate;

  if (config.enabled === false) {
    return null;
  }

  const isDark = selectedTheme === 'dark';
  const isBypassed = Boolean(dspState?.bypass);

  const handleClick = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (toggleDialog) {
      toggleDialog();
    }
  };

  return (
    <button
      type="button"
      id={windowId ? `mirador-audiodsp-topbar-btn-${windowId}` : 'mirador-audiodsp-topbar-btn'}
      onClick={handleClick}
      aria-label={t('audioDsp.title', 'Audio DSP Equalizer & Noise Filters')}
      title={t('audioDsp.title', 'Audio DSP Equalizer & Noise Filters')}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '6px 12px',
        margin: '0 4px',
        borderRadius: '6px',
        border: isDialogOpen
          ? '1px solid #0284c7'
          : isDark ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid #cbd5e1',
        background: isDialogOpen
          ? isDark ? 'rgba(2, 132, 199, 0.25)' : '#f0f9ff'
          : isDark ? '#1e293b' : '#ffffff',
        color: isDialogOpen
          ? isDark ? '#38bdf8' : '#0369a1'
          : isDark ? '#f8fafc' : '#334155',
        cursor: 'pointer',
        fontWeight: 600,
        fontSize: '13px',
        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        transition: 'all 0.15s ease',
        gap: '6px',
      }}
    >
      <span
        style={{
          width: '7px',
          height: '7px',
          borderRadius: '50%',
          background: !isBypassed ? '#22c55e' : '#ef4444',
          boxShadow: !isBypassed ? '0 0 5px #22c55e' : 'none',
        }}
      />
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ color: isDialogOpen ? (isDark ? '#38bdf8' : '#0284c7') : (isDark ? '#94a3b8' : '#64748b') }}
      >
        <path d="M4 21v-7" />
        <path d="M4 10V3" />
        <path d="M12 21v-9" />
        <path d="M12 8V3" />
        <path d="M20 21v-5" />
        <path d="M20 12V3" />
        <path d="M1 14h6" />
        <path d="M9 8h6" />
        <path d="M17 16h6" />
      </svg>
      <span>{t('audioDsp.rack', 'DSP Rack')}</span>
    </button>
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
  };
};

export default {
  target: 'WindowTopBarPluginArea',
  mode: 'add',
  name: 'AudioDspTopBarButtonPlugin',
  component: AudioDspButton,
  mapStateToProps,
  mapDispatchToProps,
  reducers: {
    audioDsp: audioDspReducer,
  },
  config: {
    translations,
  },
};
