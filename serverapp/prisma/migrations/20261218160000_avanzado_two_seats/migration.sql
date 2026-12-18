-- Avanzado incluye al dueño + 1 empleado (2 cupos).
UPDATE "SubscriptionPlan"
SET content = jsonb_set(
    COALESCE(content, '{}'::jsonb),
    '{capacity,includedSeats}',
    '2'::jsonb,
    true
)
WHERE id = 'AVANZADO';

-- Las organizaciones que ya están en Avanzado suben su tope de cupos.
UPDATE "Organization" o
SET "maxSeats" = 2
WHERE o."maxSeats" < 2
  AND EXISTS (
    SELECT 1
    FROM "Subscription" s
    WHERE s."organizationId" = o.id
      AND s."planId" = 'AVANZADO'
      AND s.status = 'ACTIVE'
      AND s."deletedAt" IS NULL
  );
