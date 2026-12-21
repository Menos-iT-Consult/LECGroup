import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import { resolve } from 'node:path';

function programFormRoutes(): Plugin {
  return {
    name: 'program-form-routes',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (!request.url) {
          next();
          return;
        }
        const [pathname, query] = request.url.split('?', 2);
        const match = pathname.match(/^\/[^/]+\/(register|volunteer)\/?$/);
        if (match) {
          request.url = `/${match[1]}/index.html${query ? `?${query}` : ''}`;
        }
        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), programFormRoutes()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5000' }
  },
  build: {
    rollupOptions: {
      input: {
        public: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin/index.html'),
        scanner: resolve(__dirname, 'scanner/index.html'),
        usher: resolve(__dirname, 'usher/index.html'),
        programs: resolve(__dirname, 'programs/index.html'),
        gallery: resolve(__dirname, 'gallery/index.html'),
        masterclasses: resolve(__dirname, 'masterclasses/index.html'),
        careers: resolve(__dirname, 'careers/index.html'),
        partner: resolve(__dirname, 'partner/index.html'),
        program: resolve(__dirname, 'program/index.html'),
        privacy: resolve(__dirname, 'privacy/index.html'),
        terms: resolve(__dirname, 'terms/index.html'),
        cookies: resolve(__dirname, 'cookies/index.html'),
        volunteer: resolve(__dirname, 'volunteer/index.html'),
        register: resolve(__dirname, 'register/index.html')
      }
    }
  }
});
