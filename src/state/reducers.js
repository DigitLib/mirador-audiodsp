import { ActionTypes } from './actionTypes';
import { INITIAL_DSP_STATE } from '../audio/presets';

const initialState = {};

const getExistingDspState = (state) => {
  if (!state || typeof state !== 'object') return INITIAL_DSP_STATE;
  const keys = Object.keys(state);
  for (const k of keys) {
    if (state[k]?.dsp) {
      return state[k].dsp;
    }
  }
  return INITIAL_DSP_STATE;
};

export const audioDspReducer = (state = initialState, action) => {
  if (!action || !action.type) {
    return state;
  }

  // Handle Mirador native window removal to reset window state cleanly
  if (action.type === 'mirador/REMOVE_WINDOW' || action.type === 'REMOVE_WINDOW') {
    const nextState = { ...state };
    if (action.windowId && nextState[action.windowId]) {
      delete nextState[action.windowId];
    }
    return nextState;
  }

  if (!action.type.startsWith('mirador-audiodsp/')) {
    return state;
  }

  const windowId = action.windowId || Object.keys(state)[0] || 'default-window';
  const baseDsp = getExistingDspState(state);
  const currentWindowState = state[windowId] || {
    dialogOpen: false,
    dsp: JSON.parse(JSON.stringify(baseDsp)),
  };

  switch (action.type) {
    case ActionTypes.TOGGLE_DSP_DIALOG:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dialogOpen: !currentWindowState.dialogOpen,
        },
      };

    case ActionTypes.SET_DSP_DIALOG_OPEN:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dialogOpen: Boolean(action.open),
        },
      };

    case ActionTypes.SET_DSP_BYPASS:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            bypass: action.bypass,
          },
        },
      };

    case ActionTypes.SET_DSP_OUTPUT_GAIN:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            outputGain: action.gain,
            activePresetId: 'custom',
          },
        },
      };

    case ActionTypes.SET_EQ_BAND_GAIN:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            activePresetId: 'custom',
            eqBands: (currentWindowState.dsp.eqBands || []).map((b) =>
              b.id === action.bandId ? { ...b, gain: action.gain } : b
            ),
          },
        },
      };

    case ActionTypes.SET_DEHUMMER_CONFIG:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            dehummer: {
              ...currentWindowState.dsp.dehummer,
              ...action.config,
            },
          },
        },
      };

    case ActionTypes.SET_NOISE_GATE_CONFIG:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            noiseGate: {
              ...currentWindowState.dsp.noiseGate,
              ...action.config,
            },
          },
        },
      };

    case ActionTypes.SET_FILTERS_CONFIG:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...currentWindowState.dsp,
            filters: {
              ...currentWindowState.dsp.filters,
              ...action.config,
            },
          },
        },
      };

    case ActionTypes.APPLY_DSP_PRESET:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: {
            ...action.presetState,
            activePresetId: action.presetId,
          },
        },
      };

    case ActionTypes.RESET_DSP_STATE:
      return {
        ...state,
        [windowId]: {
          ...currentWindowState,
          dsp: JSON.parse(JSON.stringify(INITIAL_DSP_STATE)),
        },
      };

    default:
      return state;
  }
};

