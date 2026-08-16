import React, { useRef } from 'react';

/**
 * AudioDspVideoViewerPlugin
 * Fixes React key warnings in Mirador's VideoViewer and ensures
 * smooth playback without forcing CORS restrictions on external S3 media.
 */
const CustomVideoViewer = (props) => {
  const captions = props.captions || props.targetProps?.captions || [];
  const videoOptions = props.videoOptions || props.targetProps?.videoOptions || {};
  const videoResources = props.videoResources || props.targetProps?.videoResources || [];
  const containerRef = useRef(null);

  return (
    <div
      ref={containerRef}
      style={{
        alignItems: 'center',
        display: 'flex',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        background: '#000000',
        position: 'relative',
      }}
    >
      <video
        controls
        playsInline
        crossOrigin="anonymous"
        style={{
          maxHeight: '100%',
          maxWidth: '100%',
          width: '100%',
          outline: 'none',
        }}
        {...videoOptions}
      >
        {videoResources.map((resource, index) => (
          <source
            key={resource.id || `video-source-${index}-${resource.getFormat?.() || 'mp4'}`}
            src={resource.id}
            type={typeof resource.getFormat === 'function' ? resource.getFormat() : undefined}
          />
        ))}
        {captions.map((caption, index) => (
          <track
            key={caption.id || `video-caption-${index}-${caption.getProperty?.('language') || 'en'}`}
            src={caption.id}
            label={typeof caption.getDefaultLabel === 'function' ? caption.getDefaultLabel() : undefined}
            srcLang={typeof caption.getProperty === 'function' ? caption.getProperty('language') : undefined}
          />
        ))}
      </video>
    </div>
  );
};

export default {
  target: 'VideoViewer',
  mode: 'wrap',
  name: 'AudioDspVideoViewerPlugin',
  component: CustomVideoViewer,
};


