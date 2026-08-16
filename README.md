# mirador-audiodsp

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![IIIF Presentation 3.0](https://img.shields.io/badge/IIIF-Presentation%203.0-brightgreen.svg)](https://iiif.io/api/presentation/3.0/)
[![Mirador 4](https://img.shields.io/badge/Mirador-v4.0.0-orange.svg)](https://projectmirador.org/)
[![Status](https://img.shields.io/badge/Status-Development%20%26%20Testing-yellow.svg)](#)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-success.svg)](https://digitlib.github.io/mirador-audiodsp)

> **Mirador 4 & 3 Plugin for Real-Time Web Audio DSP (Digital Signal Processing)**
> Provides a 10-band parametric equalizer, 50Hz/60Hz mains hum remover, dynamic noise gate, brickwall limiter, real-time FFT spectrum visualizer, and archival restoration presets for IIIF 3.0 Sound Canvases and `accompanyingCanvas` manifests. Built with modern Vite and React.

🌐 **Live Demo**: [https://digitlib.github.io/mirador-audiodsp](https://digitlib.github.io/mirador-audiodsp)

<p align="center">
  <img src="screenshots/img.png" alt="Mirador Audio DSP Plugin" width="850" />
</p>

---

> [!NOTE]
> **Development & Testing Version**: This package is currently in active development and has not been published to npm yet. To test or integrate the plugin, follow the local setup instructions below.

---

## Key Features

- **10-Band Parametric Equalizer**: Biquad filter chain (31Hz–16kHz) with live gain adjustments (±12dB).
- **Mains De-Hummer**: High-Q notch filters targeting 50Hz (UK/EU/Asia) and 60Hz (Americas) AC electrical noise, with 4 harmonic notch suppression stages.
- **Sub-Rumble & De-Hiss Filters**: High-pass filter (20Hz–160Hz) to eliminate turntable rumble, and low-pass filter (3.5kHz–18kHz) to eliminate tape hiss.
- **Dynamic Spectral Noise Gate**: Envelope follower with adjustable threshold and reduction floor for clean speech pauses in oral histories.
- **Brickwall Peak Limiter**: Prevents digital clipping on heavily equalized archival assets.
- **Real-Time FFT Spectrum Visualizer**: High-definition frequency visualizer adapting to light and dark themes.
- **Background Processing & Minimize Support**: Minimizing the rack leaves DSP filters running uninterrupted in the background.
- **Full Internationalization (i18n)**: Native `react-i18next` support with complete English (`en`) and Serbian Cyrillic (`sr`) translations.
- **IIIF 3.0 Accompanying Canvas Support**: Fully compliant with [IIIF Cookbook Recipe 0014: Audio Presentation with Accompanying Image](https://iiif.io/api/cookbook/recipe/0014-accompanyingcanvas/manifest.json).
- **Redux Architecture**: Integrates into the Mirador 4 / Redux store via standard actions, reducers, and selectors.

---

## Local Development & Testing Setup

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/digitlib/mirador-audiodsp.git
cd mirador-audiodsp
npm install
```

### 2. Run the Interactive Demo Viewer

Start the local Vite development server with the bundled Mirador viewer and sample IIIF audio/video manifests:

```bash
npm run dev
```

Open your browser at **`http://localhost:3000`** to test:
- **IIIF Cookbook Recipe 0003**: Video Recipe
- **IIIF Cookbook Recipe 0002**: Audio Recipe
- **IIIF Cookbook Recipe 0014**: Mahler Symphony No. 3 (Audio with Accompanying Canvas)

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server at `http://localhost:3000` with hot module reloading. |
| `npm run build:lib` | Builds the production library bundles (`dist/mirador-audiodsp.es.js` and `dist/mirador-audiodsp.cjs.js`). |
| `npm run build:demo` | Builds the standalone interactive demo site for GitHub Pages. |
| `npm run preview` | Locally previews the production demo build. |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Cleans up the `dist/` build directory. |

---

## Using in Local Mirador Projects

To test this plugin within another local project before npm publication:

### Option A: Local Relative Import (Monorepo or Same Workspace)

```javascript
import Mirador from 'mirador';
import miradorAudioDspPlugins from './path/to/mirador-audiodsp/src/index.js';

const config = {
  id: 'mirador-viewer',
  windows: [
    {
      manifestId: 'https://iiif.io/api/cookbook/recipe/0014-accompanyingcanvas/manifest.json',
      canvasId: 'https://iiif.io/api/cookbook/recipe/0014-accompanyingcanvas/canvas',
    },
  ],
  window: {
    audioDsp: {
      enabled: true,
      visible: false,
    },
  },
};

Mirador.viewer(config, [
  ...miradorAudioDspPlugins,
]);
```

### Option B: Using `npm link`

In this repository:
```bash
npm link
```

In your consumer Mirador application:
```bash
npm link mirador-audiodsp
```

Then import normally:
```javascript
import Mirador from 'mirador';
import miradorAudioDspPlugins from 'mirador-audiodsp';

Mirador.viewer(config, [
  ...miradorAudioDspPlugins,
]);
```

---

## License

Licensed under the [Apache License 2.0](LICENSE).
