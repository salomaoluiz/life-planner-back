-- Spec 191: the unit of a daily quantity goal on a routine task. Additive, in its own migration (the next one uses the type).
-- Rollback: DROP TYPE "RoutineGoalUnit" (after the next migration is rolled back).
CREATE TYPE "RoutineGoalUnit" AS ENUM ('GLASSES', 'ML', 'PAGES', 'MINUTES', 'HOURS', 'KM', 'STEPS', 'TIMES', 'CUSTOM');
