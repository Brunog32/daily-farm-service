import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        projects: [
            { test: { name: 'unit', include: ['src/**/*.test.{js,jsx}', 'functions/test/**/*.test.js'], environment: 'node' } },
            // Necesitan los emuladores corriendo: npm run test:rules
            { test: { name: 'rules', include: ['tests/rules/**/*.test.js'], environment: 'node', fileParallelism: false, testTimeout: 20000 } },
        ],
    },
});
