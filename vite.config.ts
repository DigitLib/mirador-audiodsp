import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const isLib = process.env.BUILD_LIB === 'true' || mode === 'lib';

  if (isLib) {
    return {
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'),
        },
      },
      build: {
        outDir: 'dist',
        sourcemap: true,
        lib: {
          entry: path.resolve(__dirname, 'src/index.js'),
          name: 'MiradorAudioDsp',
          formats: ['es', 'cjs'],
          fileName: (format) => `mirador-audiodsp.${format === 'es' ? 'es' : 'cjs'}.js`,
        },
        rollupOptions: {
          external: ['react', 'react-dom', 'react-i18next', 'mirador'],
          output: {
            exports: 'named',
            globals: {
              react: 'React',
              'react-dom': 'ReactDOM',
              'react-i18next': 'ReactI18next',
              mirador: 'Mirador',
            },
          },
        },
      },
    };
  }

  return {
    base: './',
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
  };
});
