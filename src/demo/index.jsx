import Mirador from 'mirador';
import audioDspPlugin from '../index';
import translations from '../locales';

// Initialize native Mirador 4 viewer with the Audio DSP Plugin
const config = {
  id: 'mirador',
  selectedTheme: 'light',
  language: 'en',
  windows: [
    {
      manifestId: 'https://iiif.io/api/cookbook/recipe/0003-mvm-video/manifest.json',
      canvasId: 'https://iiif.io/api/cookbook/recipe/0003-mvm-video/canvas',
      view: 'single',
    },
  ],
  catalog: [
    {
      manifestId: 'https://iiif.io/api/cookbook/recipe/0003-mvm-video/manifest.json',
      provider: 'IIIF Cookbook (Video Recipe 0003)',
    },
    {
      manifestId: 'https://iiif.io/api/cookbook/recipe/0002-mvm-audio/manifest.json',
      provider: 'IIIF Cookbook (Audio Recipe 0002)',
    },
    {
      manifestId: 'https://iiif.io/api/cookbook/recipe/0014-accompanyingcanvas/manifest.json',
      provider: 'IIIF Cookbook (Mahler Symphony No. 3 Audio with Accompanying Canvas)',
    },
  ],
  workspace: {
    showZoomControls: true,
    type: 'mosaic',
  },
  workspaceControlPanel: {
    enabled: true,
  },
  window: {
    allowClose: true,
    allowMaximize: true,
    allowFullscreen: true,
    sideBarOpen: false,
    defaultSideBarPanel: 'info',
    audioDsp: {
      enabled: true,
      selectable: true,
      visible: false,
    },
    textOverlay: {
      enabled: true,
      selectable: true,
      visible: false,
    },
  },
  translations: {
    en: {
      openCompanionWindow_audioDsp: 'Audio DSP Equalizer & Noise Filters',
      ...translations.en,
    },
    sr: {
      openCompanionWindow_audioDsp: 'Audio DSP Еквилајзер и Филтери',
      ...translations.sr,
    },
  },
};

// Start Mirador viewer with the audioDspPlugin extension
Mirador.viewer(config, [
  ...audioDspPlugin,
]);
