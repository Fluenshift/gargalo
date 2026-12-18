/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { vercelPreview } from './vercelPreview.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), vercelPreview()],
  build: {
    rolldownOptions: {
      // The libraries change less often than the game: in their own file they stay cached across deploys.
      output: {
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules/ }],
        },
      },
    },
  },
  test: {
    // Simulation tests are CPU-bound and deterministic; 5 s flakes on a loaded machine.
    testTimeout: 20_000,
    coverage: {
      provider: 'v8',
      // Logic lives in .ts; React screens (.tsx) are checked with the verify-ui skill, not unit tests.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/sim/worker.ts'],
      reporter: ['text-summary', 'lcov'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
})
