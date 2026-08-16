import { ActionTypes } from './actionTypes';

export const toggleDspDialog = (windowId) => ({
  type: ActionTypes.TOGGLE_DSP_DIALOG,
  windowId,
});

export const setDspDialogOpen = (windowId, open) => ({
  type: ActionTypes.SET_DSP_DIALOG_OPEN,
  windowId,
  open,
});

export const setDspBypass = (windowId, bypass) => ({
  type: ActionTypes.SET_DSP_BYPASS,
  windowId,
  bypass,
});

export const setDspOutputGain = (windowId, gain) => ({
  type: ActionTypes.SET_DSP_OUTPUT_GAIN,
  windowId,
  gain,
});

export const setEqBandGain = (windowId, bandId, gain) => ({
  type: ActionTypes.SET_EQ_BAND_GAIN,
  windowId,
  bandId,
  gain,
});

export const setDehummerConfig = (windowId, config) => ({
  type: ActionTypes.SET_DEHUMMER_CONFIG,
  windowId,
  config,
});

export const setNoiseGateConfig = (windowId, config) => ({
  type: ActionTypes.SET_NOISE_GATE_CONFIG,
  windowId,
  config,
});

export const setFiltersConfig = (windowId, config) => ({
  type: ActionTypes.SET_FILTERS_CONFIG,
  windowId,
  config,
});

export const applyDspPreset = (windowId, presetId, presetState) => ({
  type: ActionTypes.APPLY_DSP_PRESET,
  windowId,
  presetId,
  presetState,
});

export const resetDspState = (windowId) => ({
  type: ActionTypes.RESET_DSP_STATE,
  windowId,
});
