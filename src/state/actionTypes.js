/**
 * Mirador Audio DSP Redux Action Types
 */

export const ActionTypes = {
  TOGGLE_DSP_DIALOG: 'mirador-audiodsp/TOGGLE_DSP_DIALOG',
  SET_DSP_DIALOG_OPEN: 'mirador-audiodsp/SET_DSP_DIALOG_OPEN',
  SET_DSP_BYPASS: 'mirador-audiodsp/SET_DSP_BYPASS',
  SET_DSP_OUTPUT_GAIN: 'mirador-audiodsp/SET_DSP_OUTPUT_GAIN',
  SET_EQ_BAND_GAIN: 'mirador-audiodsp/SET_EQ_BAND_GAIN',
  SET_EQ_BAND_Q: 'mirador-audiodsp/SET_EQ_BAND_Q',
  SET_DEHUMMER_CONFIG: 'mirador-audiodsp/SET_DEHUMMER_CONFIG',
  SET_NOISE_GATE_CONFIG: 'mirador-audiodsp/SET_NOISE_GATE_CONFIG',
  SET_FILTERS_CONFIG: 'mirador-audiodsp/SET_FILTERS_CONFIG',
  APPLY_DSP_PRESET: 'mirador-audiodsp/APPLY_DSP_PRESET',
  RESET_DSP_STATE: 'mirador-audiodsp/RESET_DSP_STATE',
};
