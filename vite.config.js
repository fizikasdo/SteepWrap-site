import { defineConfig } from 'vite';
import { readFileSync } from 'fs';
import { dirname, resolve, sep } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const partialsDir = resolve(__dirname, 'partials');

// ============================================================================
// Мини-плагин для сборки HTML из переиспользуемых фрагментов (чанки/partials)
// Поддерживает синтаксис:
//   <!-- @include partials/header-ru.html root="." home-href="#about" -->
// и подстановку переменных {{root}}, {{home-href}}, {{active-*}} внутри фрагмента.
// Работает без сторонних пакетов как в dev-режиме, так и при сборке (npm run build).
// ============================================================================
function htmlPartialsPlugin() {
  const includeRegex = /<!--\s*@include\s+([^\s]+)((?:\s+[a-zA-Z0-9_-]+="[^"]*")*)\s*-->/g;
  const attrRegex = /([a-zA-Z0-9_-]+)="([^"]*)"/g;

  function renderIncludes(html, depth = 0) {
    if (depth > 5) {
      throw new Error('Превышена максимальная глубина вложенности @include');
    }

    return html.replace(includeRegex, (_, relPath, rawAttrs = '') => {
      const filePath = resolve(__dirname, relPath);
      if (!filePath.startsWith(partialsDir + sep)) {
        throw new Error(`Фрагмент должен находиться внутри папки partials/: ${relPath}`);
      }

      let content = readFileSync(filePath, 'utf-8').trim();
      const params = {};

      for (const match of rawAttrs.matchAll(attrRegex)) {
        params[match[1]] = match[2];
      }

      if (params.active) {
        params[`active-${params.active}`] = ' aria-current="page"';
      }

      content = content.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, (_, key) => params[key] ?? '');

      return renderIncludes(content, depth + 1);
    });
  }

  return {
    name: 'steppewrap-html-partials',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return renderIncludes(html);
      },
    },
    configureServer(server) {
      server.watcher.add(partialsDir);
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(partialsDir + sep)) {
        server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
  };
}

// ============================================================================
// Конфигурация локального сервера и сборщика Vite
// Vite используется для:
// 1. Быстрого запуска сайта на компьютере во время разработки (npm run dev)
// 2. Сборки готовых файлов для загрузки на хостинг (npm run build)
// ============================================================================

export default defineConfig({
  plugins: [htmlPartialsPlugin()],

  // Настройки локального сервера для предпросмотра
  server: {
    port: 3000,          // Запуск на порту 3000
    host: '0.0.0.0',     // Доступен для предпросмотра в системе
    allowedHosts: true,  // Разрешаем прокси-домены предпросмотра
  },

  // Настройки сборки сайта в папку dist
  build: {
    rollupOptions: {
      // Перечисляем все HTML-страницы проекта, чтобы сборщик их не потерял
      input: {
        main: resolve(__dirname, 'index.html'),                // Главная страница (RU)
        enIndex: resolve(__dirname, 'en/index.html'),          // Главная страница (EN)
        enResearch: resolve(__dirname, 'en/research.html'),    // Исследование (EN)
        enBlog: resolve(__dirname, 'en/blog.html'),            // Блог (EN)
        enTeam: resolve(__dirname, 'en/team.html'),            // Команда (EN)
        ruResearch: resolve(__dirname, 'ru/research.html'),    // Исследование (RU)
        ruBlog: resolve(__dirname, 'ru/blog.html'),            // Блог (RU)
        ruTeam: resolve(__dirname, 'ru/team.html'),            // Команда (RU)
      },
    },
  },
});
