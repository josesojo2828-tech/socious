-- Caja opt-in: las cuentas que ya tenían el control de turnos encendido se
-- apagan. Solo se tocan las organizaciones que lo declararon explícitamente
-- en `true`; las que no tienen settings (NULL) o no tienen la sección `cash`
-- heredan el nuevo default (`shiftControl: false`) desde
-- DEFAULT_TENANT_SETTINGS, sin necesidad de escribir nada.
--
-- No toca ninguna otra sección de `settings`: jsonb_set escribe una sola hoja.
UPDATE "Organization"
SET settings = jsonb_set(settings, '{cash,shiftControl}', 'false'::jsonb, true)
WHERE settings -> 'cash' ->> 'shiftControl' = 'true';
