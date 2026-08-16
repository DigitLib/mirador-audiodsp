/**
 * MiradorAudioDspEngine - Web Audio API Signal Chain for Mirador 3 & 4
 */

// Shared global AudioContext singleton across Mirador viewer sessions
function getGlobalAudioContext(createIfNeeded = false) {
  if (typeof window === 'undefined') return null;
  if (!window.__MIRADOR_AUDIO_DSP_SHARED_CTX__ || window.__MIRADOR_AUDIO_DSP_SHARED_CTX__.state === 'closed') {
    if (createIfNeeded) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          window.__MIRADOR_AUDIO_DSP_SHARED_CTX__ = new AudioCtx();
        } catch (e) {
          console.warn('[mirador-audiodsp] AudioContext creation deferred:', e);
        }
      }
    }
  }
  return window.__MIRADOR_AUDIO_DSP_SHARED_CTX__ || null;
}

export class MiradorAudioDspEngine {
  constructor() {
    this.ctx = null;
    this.sourceNode = null;
    this.detectorNode = null;
    this.highpassFilter = null;
    this.lowpassFilter = null;
    this.eqFilters = [];
    this.notchFilters = [];
    this.noiseGateGainNode = null;
    this.masterGainNode = null;
    this.limiterNode = null;
    this.analyserNode = null;
    this.attachedElement = null;
    this.gateAnimFrame = null;
    this.lastGateGain = 1.0;
    this.lastDspState = null;
    this._listeners = [];
    this._isChainBuilt = false;
    this._isSourceConnected = false;
    this._connectedElement = null;
  }

  getAudioContext(forceCreate = true) {
    this.ctx = getGlobalAudioContext(forceCreate);
    return this.ctx;
  }

  resumeContext() {
    const ctx = this.getAudioContext(true);
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  attachMediaElement(mediaElement) {
    if (!mediaElement) return;

    if (this.attachedElement === mediaElement && this.sourceNode && this._isChainBuilt) {
      if (this.lastDspState) this.applyState(this.lastDspState);
      return;
    }

    this.attachedElement = mediaElement;
    this._cleanupListeners();

    const userEvents = ['play', 'playing', 'pointerdown', 'click', 'touchstart', 'volumechange', 'canplay'];
    const handleGesture = () => {
      this.resumeContext();
      this.ensureDspAttached(mediaElement);
    };

    userEvents.forEach((evt) => {
      mediaElement.addEventListener(evt, handleGesture, { passive: true });
      this._listeners.push({ el: mediaElement, evt, handler: handleGesture });
    });

    // Also listen to document-level gestures to resume AudioContext immediately
    const handleDocGesture = () => {
      this.resumeContext();
      if (this.attachedElement) {
        this.ensureDspAttached(this.attachedElement);
      }
    };
    ['click', 'keydown', 'pointerdown', 'touchstart'].forEach((evt) => {
      document.addEventListener(evt, handleDocGesture, { passive: true });
      this._listeners.push({ el: document, evt, handler: handleDocGesture });
    });

    // Try attaching immediately
    this.ensureDspAttached(mediaElement);
  }

  _cleanupListeners() {
    if (this._listeners && this._listeners.length > 0) {
      this._listeners.forEach(({ el, evt, handler }) => {
        try {
          el.removeEventListener(evt, handler);
        } catch (e) {}
      });
      this._listeners = [];
    }
  }

  ensureDspAttached(mediaElement) {
    const el = mediaElement || this.attachedElement;
    if (!el) return;

    try {
      const ctx = this.getAudioContext(true);
      if (!ctx) return;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      // Build chain first so destination routing is fully ready
      if (!this._isChainBuilt) {
        this.buildDspChain();
      }

      // Retrieve or create the MediaElementAudioSourceNode on the element
      if (el._miradorDspSourceNode && el._miradorDspCtx === ctx) {
        this.sourceNode = el._miradorDspSourceNode;
      } else {
        try {
          this.sourceNode = ctx.createMediaElementSource(el);
          el._miradorDspSourceNode = this.sourceNode;
          el._miradorDspCtx = ctx;
        } catch (err) {
          if (el._miradorDspSourceNode) {
            this.sourceNode = el._miradorDspSourceNode;
          } else {
            console.warn('[mirador-audiodsp] MediaElementSource notice:', err.message);
          }
        }
      }

      const isAlreadyConnected = this.sourceNode && this._isSourceConnected && this._connectedElement === el;
      if (!isAlreadyConnected && this.sourceNode && this.highpassFilter && this.detectorNode) {
        try {
          this.sourceNode.disconnect();
        } catch (e) {}
        try {
          this.sourceNode.connect(this.highpassFilter);
          this.sourceNode.connect(this.detectorNode);
          this._isSourceConnected = true;
          this._connectedElement = el;
        } catch (e) {}
      }

      if (this.lastDspState) {
        this.applyState(this.lastDspState);
      }
    } catch (e) {
      console.warn('[mirador-audiodsp] Audio routing notice:', e);
    }
  }

  buildDspChain() {
    const ctx = this.getAudioContext(true);
    if (!ctx) return;

    // Side-chain detector node for the Noise Gate (analyzes pre-gate signal)
    this.detectorNode = ctx.createAnalyser();
    this.detectorNode.fftSize = 256;
    this.detectorNode.smoothingTimeConstant = 0.3;

    // Rumble / Highpass filter
    this.highpassFilter = ctx.createBiquadFilter();
    this.highpassFilter.type = 'highpass';
    this.highpassFilter.frequency.value = 10;
    this.highpassFilter.Q.value = 0.707;

    // Lowpass filter
    this.lowpassFilter = ctx.createBiquadFilter();
    this.lowpassFilter.type = 'lowpass';
    this.lowpassFilter.frequency.value = 22000;
    this.lowpassFilter.Q.value = 0.707;

    // 10-Band Graphic Equalizer
    const defaultFrequencies = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    this.eqFilters = defaultFrequencies.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      if (idx === 0) {
        filter.type = 'lowshelf';
      } else if (idx === defaultFrequencies.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.4;
      }
      filter.frequency.value = freq;
      filter.gain.value = 0;
      return filter;
    });

    // De-Hummer Notch filters (using peaking filters with gain 0 when inactive)
    this.notchFilters = [1, 2, 3, 4].map((mult) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = 60 * mult;
      filter.Q.value = 10.0;
      filter.gain.value = 0; // 0 dB = 100% transparent when disabled
      return filter;
    });

    // Noise Gate Gain Node
    this.noiseGateGainNode = ctx.createGain();
    this.noiseGateGainNode.gain.value = 1.0;

    // Master Output Gain
    this.masterGainNode = ctx.createGain();
    this.masterGainNode.gain.value = 1.0;

    // Output Limiter / Soft Safety Compressor
    this.limiterNode = ctx.createDynamicsCompressor();
    this.limiterNode.threshold.value = -0.2;
    this.limiterNode.knee.value = 12;
    this.limiterNode.ratio.value = 4;
    this.limiterNode.attack.value = 0.005;
    this.limiterNode.release.value = 0.05;

    // Spectrum Visualizer Analyser Node
    this.analyserNode = ctx.createAnalyser();
    this.analyserNode.fftSize = 512;
    this.analyserNode.smoothingTimeConstant = 0.8;

    // Connect pre-gate detector to source
    if (this.sourceNode) {
      try {
        this.sourceNode.connect(this.detectorNode);
      } catch (e) {}
    }

    // Connect main audio serial processing chain
    let currentNode = this.highpassFilter;

    if (this.sourceNode) {
      try {
        this.sourceNode.connect(currentNode);
      } catch (e) {}
    }

    currentNode.connect(this.lowpassFilter);
    currentNode = this.lowpassFilter;

    for (const filter of this.eqFilters) {
      currentNode.connect(filter);
      currentNode = filter;
    }

    for (const notch of this.notchFilters) {
      currentNode.connect(notch);
      currentNode = notch;
    }

    currentNode.connect(this.noiseGateGainNode);
    currentNode = this.noiseGateGainNode;

    currentNode.connect(this.masterGainNode);
    currentNode = this.masterGainNode;

    currentNode.connect(this.limiterNode);
    currentNode = this.limiterNode;

    currentNode.connect(this.analyserNode);
    this.analyserNode.connect(ctx.destination);

    this._isChainBuilt = true;
    this._startNoiseGateLoop();
  }

  _startNoiseGateLoop() {
    if (this.gateAnimFrame) {
      cancelAnimationFrame(this.gateAnimFrame);
      this.gateAnimFrame = null;
    }

    const timeDomainBuffer = new Uint8Array(256);

    const checkGate = () => {
      this.gateAnimFrame = requestAnimationFrame(checkGate);

      if (!this.ctx || !this.detectorNode || !this.noiseGateGainNode) return;
      const dsp = this.lastDspState;
      if (!dsp || dsp.bypass || !dsp.noiseGate || !dsp.noiseGate.enabled) {
        if (this.lastGateGain !== 1.0) {
          const now = this.ctx.currentTime;
          this.noiseGateGainNode.gain.cancelScheduledValues(now);
          this.noiseGateGainNode.gain.setValueAtTime(1.0, now);
          this.lastGateGain = 1.0;
        }
        return;
      }

      this.detectorNode.getByteTimeDomainData(timeDomainBuffer);
      let sum = 0;
      for (let i = 0; i < timeDomainBuffer.length; i++) {
        const norm = (timeDomainBuffer[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / timeDomainBuffer.length);
      const rmsDb = 20 * Math.log10(Math.max(rms, 1e-5));

      const threshold = dsp.noiseGate.threshold || -42;
      const reductionDb = dsp.noiseGate.reduction || -20;
      const reductionGain = Math.pow(10, reductionDb / 20);

      // Fast attack when speech/signal appears, smooth release during silence
      const isSignalPresent = rmsDb >= threshold;
      const targetGain = isSignalPresent ? 1.0 : reductionGain;

      if (Math.abs(this.lastGateGain - targetGain) > 0.02) {
        const now = this.ctx.currentTime;
        const rampDuration = isSignalPresent ? 0.008 : 0.1;
        this.noiseGateGainNode.gain.cancelScheduledValues(now);
        this.noiseGateGainNode.gain.linearRampToValueAtTime(targetGain, now + rampDuration);
        this.lastGateGain = targetGain;
      }
    };

    checkGate();
  }

  applyState(dspState) {
    this.lastDspState = dspState;
    if (!dspState) return;

    if (!this._isChainBuilt) {
      if (this.attachedElement) {
        this.ensureDspAttached(this.attachedElement);
      }
      return;
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const maxFreq = Math.min(22000, (this.ctx.sampleRate / 2) - 100);

    // Master Output Gain
    if (this.masterGainNode) {
      const targetGain = dspState.bypass ? 1.0 : Math.pow(10, (dspState.outputGain || 0) / 20);
      try {
        this.masterGainNode.gain.cancelScheduledValues(now);
        this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, now);
        this.masterGainNode.gain.linearRampToValueAtTime(targetGain, now + 0.03);
      } catch (e) {
        this.masterGainNode.gain.value = targetGain;
      }
    }

    // 10-Band EQ Filters
    if (this.eqFilters && this.eqFilters.length > 0 && dspState.eqBands) {
      dspState.eqBands.forEach((band, idx) => {
        const filter = this.eqFilters[idx];
        if (filter) {
          const gainVal = dspState.bypass ? 0 : (band.gain || 0);
          try {
            filter.gain.cancelScheduledValues(now);
            filter.gain.setValueAtTime(filter.gain.value, now);
            filter.gain.linearRampToValueAtTime(gainVal, now + 0.03);
          } catch (e) {
            filter.gain.value = gainVal;
          }
        }
      });
    }

    // Highpass Filter (Rumble cut)
    if (this.highpassFilter && dspState.filters) {
      const hpEnabled = dspState.filters.highpassEnabled ?? (dspState.filters.highpassFreq > 20);
      const hpFreq = (hpEnabled && !dspState.bypass)
        ? Math.min(dspState.filters.highpassFreq || 45, maxFreq)
        : 10;
      try {
        this.highpassFilter.frequency.cancelScheduledValues(now);
        this.highpassFilter.frequency.setValueAtTime(this.highpassFilter.frequency.value, now);
        this.highpassFilter.frequency.linearRampToValueAtTime(hpFreq, now + 0.03);
      } catch (e) {
        this.highpassFilter.frequency.value = hpFreq;
      }
    }

    // Lowpass Filter (Hiss cut)
    if (this.lowpassFilter && dspState.filters) {
      const lpEnabled = dspState.filters.lowpassEnabled ?? (dspState.filters.lowpassFreq < 20000);
      const lpFreq = (lpEnabled && !dspState.bypass)
        ? Math.min(dspState.filters.lowpassFreq || 16000, maxFreq)
        : maxFreq;
      try {
        this.lowpassFilter.frequency.cancelScheduledValues(now);
        this.lowpassFilter.frequency.setValueAtTime(this.lowpassFilter.frequency.value, now);
        this.lowpassFilter.frequency.linearRampToValueAtTime(lpFreq, now + 0.03);
      } catch (e) {
        this.lowpassFilter.frequency.value = lpFreq;
      }
    }

    // Mains Hum Notch / Peaking Filters
    if (this.notchFilters && this.notchFilters.length > 0 && dspState.dehummer) {
      const isDehummerActive = Boolean(dspState.dehummer.enabled && !dspState.bypass);
      const baseFreq = dspState.dehummer.baseFreq || 60;
      const depth = typeof dspState.dehummer.depth === 'number' ? dspState.dehummer.depth : 24;

      this.notchFilters.forEach((notch, idx) => {
        const mult = idx + 1;
        const targetFreq = Math.min(baseFreq * mult, maxFreq);
        const targetGain = isDehummerActive ? -Math.abs(depth) : 0;

        try {
          notch.frequency.cancelScheduledValues(now);
          notch.frequency.setValueAtTime(targetFreq, now);
          notch.gain.cancelScheduledValues(now);
          notch.gain.setValueAtTime(notch.gain.value, now);
          notch.gain.linearRampToValueAtTime(targetGain, now + 0.03);
        } catch (e) {
          notch.frequency.value = targetFreq;
          notch.gain.value = targetGain;
        }
      });
    }
  }

  reset() {
    this.lastDspState = null;
    this.lastGateGain = 1.0;
    this._isSourceConnected = false;
    this._connectedElement = null;
    if (this.ctx && this._isChainBuilt) {
      const now = this.ctx.currentTime;
      if (this.masterGainNode) {
        this.masterGainNode.gain.cancelScheduledValues(now);
        this.masterGainNode.gain.setValueAtTime(1.0, now);
      }
      if (this.eqFilters) {
        this.eqFilters.forEach((f) => {
          f.gain.cancelScheduledValues(now);
          f.gain.setValueAtTime(0, now);
        });
      }
      if (this.highpassFilter) {
        this.highpassFilter.frequency.cancelScheduledValues(now);
        this.highpassFilter.frequency.setValueAtTime(10, now);
      }
      if (this.lowpassFilter) {
        this.lowpassFilter.frequency.cancelScheduledValues(now);
        this.lowpassFilter.frequency.setValueAtTime(22000, now);
      }
      if (this.notchFilters) {
        this.notchFilters.forEach((f) => {
          f.gain.cancelScheduledValues(now);
          f.gain.setValueAtTime(0, now);
        });
      }
      if (this.noiseGateGainNode) {
        this.noiseGateGainNode.gain.cancelScheduledValues(now);
        this.noiseGateGainNode.gain.setValueAtTime(1.0, now);
      }
    }
  }

  destroy() {
    this._cleanupListeners();
    if (this.gateAnimFrame) {
      cancelAnimationFrame(this.gateAnimFrame);
      this.gateAnimFrame = null;
    }
    this.reset();
  }
}


