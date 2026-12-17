import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: ({ browser }) => ({
    name: 'Gemini Idea Sorter',
    short_name: 'Idea Sorter',
    description:
      'Gắn màu viền trái, gom nhóm thư mục trực tiếp và tự động phân loại hội thoại trên Gemini Web.',
    permissions: ['storage'],
    host_permissions: ['https://gemini.google.com/*'],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'gemini-idea-sorter@mjjyv.github.io',
              strict_min_version: '113.0',
              data_collection_permissions: {
                required: ['none'],
              },
            },
          } as Record<string, unknown>,
        }
      : {}),
  }),
});
