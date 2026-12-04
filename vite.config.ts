import UnoCSS from 'unocss/vite';
import { defineConfig, type ViteDevServer } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { optimizeCssModules } from 'vite-plugin-optimize-css-modules';
import tsconfigPaths from 'vite-tsconfig-paths';
// import { createProxyMiddleware } from 'http-proxy-middleware';

import { visualizer } from 'rollup-plugin-visualizer';
import viteCompression from 'vite-plugin-compression';

import path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';

// https://vite.dev/config/
export default defineConfig((config: any) => {
  const NODE_ENV = process.env.NODE_ENV || 'development';
  const envFiles = [`.env.${NODE_ENV}`];
  for (const file of envFiles) {
    const envConfig = dotenv.parse(fs.readFileSync(file));
    for (const k in envConfig) {
      process.env[k] = envConfig[k];
    }
  }

  // 确保 VITE_BASE_PREFIX 存在并提供默认值
  const basePrefix = process.env.VITE_BASE_PREFIX || '/replaceApi';
  // console.log('NODE_ENV = ', process.env.NODE_ENV, '; VITE_API_PROXY_URL = ', process.env.VITE_API_PROXY_URL, '; basePrefix = ', basePrefix, '; locales = ', process.env.VITE_BASE_LOCALES);
  // console.log(config);

  return {
    // History routes must load assets from the site root, including on refresh.
    base: '/',
    build: {
      target: 'esnext',
      commonjsOptions: {},
      sourcemap: false,
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: ['info', 'log', 'debug'],
          drop_debugger: true,
        },
      },
      emptyOutDir: true,
      modulePreload: true,
      brotliSize: true,
      chunkSizeWarningLimit: 256,
      assetsInlineLimit: 512,
      rollupOptions: {
        treeshake: true,
        output: {
          chunkFileNames: 'static/js/[name]-[hash].js',
          entryFileNames: 'static/js/[name]-[hash].js',
          assetFileNames: (chunkInfo: any) => {
            const index = chunkInfo.name.lastIndexOf('.');
            const fileNameSuffix = chunkInfo.name.slice(index + 1);
            if (fileNameSuffix === 'css') {
              return 'static/css/[name]-[hash].[ext]';
            }
            return 'static/media/[name]-[hash].[ext]';
          },
          manualChunks(id: any) {
            if (id.includes('node_modules')) {
              if (id.includes('dayjs')) {
                return 'dayjs';
              } else {
                return id.toString().split('node_modules/')[1].split('/')[0].toString();
              }
            }
          },
        },
      },
    },
    plugins: [
      nodePolyfills({
        include: ['path', 'buffer'],
      }),
      UnoCSS(),
      tsconfigPaths(),
      config.mode === 'production' && optimizeCssModules({ apply: 'build' }),
      viteCompression({ verbose: false }),
      visualizer({ open: false, filename: 'dist/stats.html' }),
    ],
    envPrefix: ['VITE_', 'OPENAI_LIKE_API_', 'OLLAMA_API_BASE_URL', 'LMSTUDIO_API_BASE_URL', 'TOGETHER_API_BASE_URL'],
    server: {
      allowedHosts: ['localhost', '127.0.0.1', '*'],
      port: 5198,
      host: '0.0.0.0',
      strictPort: true,
      open: true,
      // https: {
      //   key: fs.readFileSync("./https/localhost-key.pem"),
      //   cert: fs.readFileSync("./https/localhost.pem"),
      // },
      hmr: {
        overlay: true,
      },
      proxy: {
        // 使用默认值确保计算属性名有效
        [basePrefix]: {
          target: process.env.VITE_API_PROXY_URL || 'http://localhost:3000', // 提供默认代理目标
          changeOrigin: true,
          rewrite: (path: string) => {
            // 动态构建正则表达式
            const regex = new RegExp(`^${basePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
            if (basePrefix === '/replaceApi') {
              return path.replace(regex, '');
            } else {
              return path.replace(regex, basePrefix);
            }
          },
          logLevel: 'info',
          configure: (proxy: any, options: any) => {
            proxy.on('proxyReq', (proxyReq: any, req: any, res: any) => {
              console.log(`[Proxy] ${req.method} ${req.url} → ${options.target}${req.url}`);
            });
            proxy.on('proxyRes', (proxyRes: any, req: any, res: any) => {
              console.log(
                `[Response] ${req.method} ${req.url} ← ${options.target}${req.url} [Status: ${proxyRes.statusCode}]`,
              );
            });
            proxy.on('error', (err: any, req: any, res: any) => {
              console.error(`[Proxy Error] ${req.method} ${req.url}:`, err.message);
            });
          },
        },
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
        },
      },
    },
  };
});

