import { INITIAL_DSP_STATE } from '../audio/presets';

export const getAudioDspConfig = (state, { windowId } = {}) => {
  const windowConfig = state?.windows?.[windowId]?.audioDsp || {};
  const globalWindowConfig = state?.config?.window?.audioDsp || {};
  const rootConfig = state?.config?.audioDsp || {};

  return {
    enabled: true,
    visible: false,
    selectable: true,
    bypass: false,
    ...rootConfig,
    ...globalWindowConfig,
    ...windowConfig,
  };
};

export const getAudioDspState = (state, { windowId } = {}) => {
  if (windowId && state?.audioDsp?.[windowId]?.dsp) {
    return state.audioDsp[windowId].dsp;
  }
  const firstKey = state?.audioDsp ? Object.keys(state.audioDsp)[0] : null;
  if (firstKey && state.audioDsp[firstKey]?.dsp) {
    return state.audioDsp[firstKey].dsp;
  }
  return INITIAL_DSP_STATE;
};

export const isAudioDspDialogOpen = (state, { windowId } = {}) => {
  const cfg = getAudioDspConfig(state, { windowId });
  if (windowId && state?.audioDsp?.[windowId]?.dialogOpen !== undefined) {
    return Boolean(state.audioDsp[windowId].dialogOpen);
  }
  const firstKey = state?.audioDsp ? Object.keys(state.audioDsp)[0] : null;
  if (firstKey && state.audioDsp[firstKey]?.dialogOpen !== undefined) {
    return Boolean(state.audioDsp[firstKey].dialogOpen);
  }
  return Boolean(cfg.visible || cfg.open);
};

export const getActivePresetId = (state, { windowId } = {}) => {
  if (windowId && state?.audioDsp?.[windowId]?.dsp) {
    return state.audioDsp[windowId].dsp.activePresetId || null;
  }
  const firstKey = state?.audioDsp ? Object.keys(state.audioDsp)[0] : null;
  if (firstKey && state.audioDsp[firstKey]?.dsp) {
    return state.audioDsp[firstKey].dsp.activePresetId || null;
  }
  return null;
};

export const getSelectedTheme = (state) => {
  return (
    state?.config?.selectedTheme ||
    state?.config?.theme?.palette?.type ||
    state?.theme?.palette?.type ||
    'light'
  );
};

