# Progressioonigraafik, rekordid ja mahuanalüüs – plaan

Spec: `docs/superpowers/specs/2026-12-06-progression-charts-records-volume-design.md`

1. `src/domain/strengthStats.ts` + testid: `estimateOneRepMax`,
   `collectLoggedSets`, `exerciseProgressionSeries`, `detectPersonalRecords`,
   `volumeByPeriod`, `volumeByExercise`.
2. `src/components/StatChart.tsx`: sõltuvusteta SVG joon-/tulpdiagramm
   valitava punktiga.
3. `src/features/stats/ExerciseProgressChart.tsx` harjutuse detailvaatesse.
4. `WorkoutPage.finishWorkout`: rekordid lõpukokkuvõttesse, bänner.
5. `src/features/stats/AnalysisPage.tsx`, marsruut `/analuus`, link lehel Veel.
6. UI-testid: `ExerciseRoutes.test.tsx`, `WorkoutPage.test.tsx`,
   `AnalysisPage.test.tsx`.
7. `npm test`, `npm run lint`, `npm run build`.
