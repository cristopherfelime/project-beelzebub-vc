import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (normalized.includes('/node_modules/sql.js/')) {
            return 'sql-wasm';
          }
          const actMatch = normalized.match(/\/src\/curriculum\/acts\/act([0-7])\.ts$/);
          if (actMatch) {
            return `act-${actMatch[1]}`;
          }
          if (
            normalized.includes('/src/components/UiIcons.tsx') ||
            normalized.includes('/src/components/InlineText.tsx') ||
            normalized.includes('/src/components/ArchNodeGraphics.tsx') ||
            normalized.includes('/src/components/AiStudioTip.tsx') ||
            normalized.includes('/src/components/ColabGpuTip.tsx') ||
            normalized.includes('/src/components/MathExpression.tsx') ||
            normalized.includes('/src/components/GlossaryContext.tsx') ||
            normalized.includes('/src/curriculum/colabLabsIndex.ts') ||
            normalized.includes('/src/engines/inlineMarkdown.ts') ||
            normalized.includes('/src/engines/mathAstEngine.ts') ||
            normalized.includes('/src/engines/glossaryEngine.ts') ||
            normalized.includes('/src/hooks/useTablistKeyboardNav.ts') ||
            normalized.includes('/src/state/progressStore.ts')
          ) {
            return 'app-core';
          }
          if (
            normalized.includes('/src/curriculum/supplementalLessons.ts') ||
            normalized.includes('/src/components/SupplementalLessonView.tsx') ||
            normalized.includes('/src/components/AnalyticsReconciliationVisual.tsx') ||
            normalized.includes('/src/components/MathPracticeVisual.tsx')
          ) {
            return 'supplemental-practice';
          }
          if (
            normalized.includes('/src/data/graduationExamBank.ts') ||
            normalized.includes('/src/components/GraduationExamModal.tsx')
          ) {
            return 'graduation-exam';
          }
          if (normalized.includes('/src/data/sqlCrucibleFixtures.ts')) {
            return 'sql-crucible-fixtures';
          }
          if (
            normalized.includes('/src/data/') ||
            normalized.includes('/src/curriculum/extras/') ||
            normalized.includes('/src/engines/sqlCrucibleEngine.ts') ||
            normalized.includes('/src/engines/interviewEngine.ts') ||
            normalized.includes('/src/engines/assessmentEngine.ts')
          ) {
            return 'crucible-data';
          }
          if (
            normalized.includes('/src/labs/DataEngineeringLab.tsx') ||
            normalized.includes('/src/engines/deSimulator.ts') ||
            normalized.includes('/src/utils/browserSqlRunner.ts') ||
            normalized.includes('/src/utils/gradeSqlSubmission.ts')
          ) {
            return 'sandbox-labs-de';
          }
          if (
            normalized.includes('/src/labs/MlOpsGenAiLab.tsx') ||
            normalized.includes('/src/engines/mlopsEngine.ts')
          ) {
            return 'sandbox-labs-mlops';
          }
          if (
            normalized.includes('/src/labs/GitCloudLab.tsx') ||
            normalized.includes('/src/engines/gitEngine.ts') ||
            normalized.includes('/src/engines/gcpEngine.ts') ||
            normalized.includes('/src/engines/privacyEngine.ts')
          ) {
            return 'sandbox-labs-cloud';
          }
          if (
            normalized.includes('/src/labs/') ||
            normalized.includes('/src/engines/systemsEngine.ts') ||
            normalized.includes('/src/engines/sparkEngine.ts')
          ) {
            return 'sandbox-labs';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.{ts,tsx}'],
  },
});
