-- Spec 186: routine tasks consume stock items. Additive: two tables, new columns with defaults or null, new constraints.
-- Ids are TEXT (Prisma uuid() strings), only gesture ids are UUID. Deleting a task or an item cascades its link rows;
-- deleting a task or mark keeps the stock movements (references set to NULL).
-- Rollback: DROP TABLE stock_scheduled_demands, routine_task_stock_items; drop the new columns and constraints of
-- routine_tasks, routine_task_marks and stock_movements.

CREATE TABLE "routine_task_stock_items" (
  "task_id" TEXT NOT NULL,
  "item_id" TEXT NOT NULL,
  "quantity" DECIMAL(14,3) NOT NULL,
  "unit" "StockUnit" NOT NULL,
  "position" SMALLINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "routine_task_stock_items_pkey" PRIMARY KEY ("task_id", "item_id"),
  CONSTRAINT "routine_task_stock_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "routine_task_stock_items_position_check" CHECK ("position" BETWEEN 0 AND 4),
  CONSTRAINT "routine_task_stock_items_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "routine_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "routine_task_stock_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "stock_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "routine_task_stock_items_item_id_idx" ON "routine_task_stock_items"("item_id");

ALTER TABLE "routine_tasks" ADD COLUMN "stock_mode" "RoutineStockMode" NOT NULL DEFAULT 'AUTO';

ALTER TABLE "routine_task_marks" ADD COLUMN "stock_gesture_id" UUID;

ALTER TABLE "stock_movements"
  ADD COLUMN "routine_task_id" TEXT,
  ADD COLUMN "routine_mark_id" TEXT;

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_routine_task_id_fkey" FOREIGN KEY ("routine_task_id") REFERENCES "routine_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_movements_routine_mark_id_fkey" FOREIGN KEY ("routine_mark_id") REFERENCES "routine_task_marks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "stock_movements_routine_task_id_idx" ON "stock_movements"("routine_task_id");
CREATE INDEX "stock_movements_routine_mark_id_idx" ON "stock_movements"("routine_mark_id");

-- References only on ROUTINE rows; a ROUTINE row may have null references (SET NULL after the task or mark is deleted).
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_routine_ref_check"
    CHECK ("reason" = 'ROUTINE' OR ("routine_task_id" IS NULL AND "routine_mark_id" IS NULL)),
  ADD CONSTRAINT "stock_movements_routine_type_check"
    CHECK ("reason" IS DISTINCT FROM 'ROUTINE' OR "type" = 'CONSUME');

CREATE TABLE "stock_scheduled_demands" (
  "item_id" TEXT NOT NULL,
  "source_type" "StockDemandSource" NOT NULL,
  "source_id" TEXT NOT NULL,
  "unit" "StockUnit" NOT NULL,
  "daily_quantity" DECIMAL(14,6) NOT NULL,
  "until" DATE,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "stock_scheduled_demands_pkey" PRIMARY KEY ("item_id", "source_type", "source_id"),
  CONSTRAINT "stock_scheduled_demands_daily_quantity_check" CHECK ("daily_quantity" >= 0),
  CONSTRAINT "stock_scheduled_demands_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "stock_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "stock_scheduled_demands_source_type_source_id_idx" ON "stock_scheduled_demands"("source_type", "source_id");
