import { BadRequestException, ForbiddenException } from "@nestjs/common";
import {
  DEFAULT_TENANT_SETTINGS,
  type TenantSettings,
} from "src/shared/constants/tenant-settings";
import { TenantSettingsService } from "./tenant-settings.service";

const ORG = "11111111-1111-4111-8111-111111111111";

/**
 * Stateful stub: the update writes back what it received, so a second `get`
 * inside the same test reads the merged result — which is exactly what the
 * service does against a real database.
 */
const makePrisma = (initial: unknown = null) => {
  let stored = initial;

  return {
    organization: {
      findUnique: jest.fn(async () => ({ settings: stored })),
      update: jest.fn(async (args: any) => {
        stored = args.data.settings;
        return { id: args.where.id, settings: stored };
      }),
    },
  };
};

const makeService = (settings: unknown = null) => {
  const prisma = makePrisma(settings);
  return {
    service: new TenantSettingsService(prisma as any),
    prisma,
  };
};

const defaults = (): TenantSettings => JSON.parse(JSON.stringify(DEFAULT_TENANT_SETTINGS));

describe("TenantSettingsService", () => {
  describe("get (total read path)", () => {
    it("returns the defaults without an organization", async () => {
      const { service, prisma } = makeService();

      const settings = await service.get(null);

      expect(settings).toEqual(DEFAULT_TENANT_SETTINGS);
      expect(prisma.organization.findUnique).not.toHaveBeenCalled();
    });

    it("returns the defaults for a never-configured organization", async () => {
      const { service } = makeService(null);

      expect(await service.get(ORG)).toEqual(DEFAULT_TENANT_SETTINGS);
    });

    it("ships a new account with the cash register disabled", async () => {
      const { service } = makeService(null);

      // Product decision, pinned here on purpose: the cash-register machinery
      // is opt-in. `shiftControl` off hides Caja from the sidebar and keeps a
      // sale from being attached to a shift. Comparing against
      // DEFAULT_TENANT_SETTINGS would pass whatever the constant says, so the
      // literal is the point of this test.
      expect((await service.get(ORG)).cash.shiftControl).toBe(false);
    });

    it("survives corrupt JSON instead of throwing", async () => {
      const { service } = makeService(42);

      const settings = await service.get(ORG);

      expect(settings).toEqual(DEFAULT_TENANT_SETTINGS);
    });

    it("keeps stored values and fills the missing fields", async () => {
      const { service } = makeService({
        cash: { shiftControl: false },
        currencies: { showEUR: true },
        nonsense: "drop me",
      });

      const settings = await service.get(ORG);

      expect(settings.cash.shiftControl).toBe(false);
      expect(settings.currencies.showEUR).toBe(true);
      // untouched section keeps its default
      expect(settings.delivery).toEqual(DEFAULT_TENANT_SETTINGS.delivery);
      // unknown keys never reach the caller
      expect(settings).not.toHaveProperty("nonsense");
    });
  });

  describe("update (strict write path)", () => {
    it("rejects a write without an organization", async () => {
      const { service } = makeService();

      await expect(
        service.update(null, { cash: { shiftControl: false } }),
      ).rejects.toThrow(ForbiddenException);
    });

    it("persists only the patched section", async () => {
      const { service, prisma } = makeService({
        delivery: { enabled: false, feeUSD: 3 },
      });

      const settings = await service.update(ORG, { routes: { enabled: true } });

      expect(settings.routes.enabled).toBe(true);
      expect(settings.delivery).toEqual({ enabled: false, feeUSD: 3 });
      expect(prisma.organization.update).toHaveBeenCalledTimes(1);
      expect(settings.cash).toEqual(DEFAULT_TENANT_SETTINGS.cash);
    });

    it("rounds the delivery fee to cents", async () => {
      const { service } = makeService();

      const settings = await service.update(ORG, {
        delivery: { feeUSD: 2.9999 },
      });

      expect(settings.delivery.feeUSD).toBe(3);
    });

    const rejects = (
      name: string,
      patch: unknown,
      expected: RegExp,
      setup?: { settings?: unknown },
    ) => {
      it(name, async () => {
        const { service } = makeService(setup?.settings);
        await expect(service.update(ORG, patch)).rejects.toThrow(expected);
      });
    };

    rejects("rejects an unknown section", { nuevo: {} }, /desconocida/i);
    rejects(
      "rejects a non-boolean check",
      { cash: { shiftControl: "yes" } },
      /verdadero o falso/i,
    );
    rejects(
      "rejects an unknown currency switch",
      { currencies: { showBTC: true } },
      /desconocida/i,
    );
    rejects(
      "rejects an unknown fulfillment type",
      { fulfillment: { enabledTypes: ["DRONE"] } },
      /Tipo de entrega desconocido/,
    );

    it("persists the inventory raw-materials toggle (S2)", async () => {
      const { service } = makeService();

      const settings = await service.update(ORG, {
        inventory: { useRawMaterials: true },
      });

      expect(settings.inventory.useRawMaterials).toBe(true);
      // untouched sibling keeps its default
      expect(settings.purchases).toEqual(
        DEFAULT_TENANT_SETTINGS.purchases,
      );
    });

    rejects(
      "rejects a non-boolean inventory flag",
      { inventory: { useRawMaterials: "yes" } },
      /verdadero o falso/i,
    );
    rejects(
      "rejects an unknown inventory key",
      { inventory: { rawMaterialMode: true } },
      /desconocida/i,
    );

    it("persists the public booking toggle (Studio)", async () => {
      const { service } = makeService();

      const settings = await service.update(ORG, {
        booking: { enabled: true },
      });

      expect(settings.booking.enabled).toBe(true);
      expect(settings.inventory).toEqual(DEFAULT_TENANT_SETTINGS.inventory);
    });

    rejects(
      "rejects a non-boolean booking flag",
      { booking: { enabled: "yes" } },
      /verdadero o falso/i,
    );
    rejects(
      "rejects an unknown booking key",
      { booking: { open: true } },
      /desconocida/i,
    );
    it("accepts an empty fulfillment list so every type can be turned off", async () => {
      const { service } = makeService();
      const settings = await service.update(ORG, {
        fulfillment: { enabledTypes: [] },
      });
      expect(settings.fulfillment.enabledTypes).toEqual([]);
    });
    rejects(
      "rejects a negative delivery fee",
      { delivery: { feeUSD: -1 } },
      /mayor o igual a cero/,
    );
    rejects(
      "rejects a malformed agency key",
      { shipping: { enabledAgencies: ["zoom sa"] } },
      /Clave de agencia inválida/,
    );
    rejects("rejects a non-object body", "nope", /objeto/i);
  });

  describe("payments.instructions (S4)", () => {
    it("nace vacío y no rompe la lectura de una cuenta vieja", async () => {
      const { service } = makeService();
      const settings = await service.get(ORG);
      expect(settings.payments.instructions).toBe("");
    });

    it("persiste el texto libre sin borrar los códigos desactivados", async () => {
      const { service } = makeService();

      const first = await service.update(ORG, {
        payments: { disabledCodes: ["CASH_USD"] },
      });
      expect(first.payments.disabledCodes).toEqual(["CASH_USD"]);

      const second = await service.update(ORG, {
        payments: { instructions: "Pago Móvil 0414-1234567, CI 12345678" },
      });
      expect(second.payments.instructions).toBe(
        "Pago Móvil 0414-1234567, CI 12345678",
      );
      expect(second.payments.disabledCodes).toEqual(["CASH_USD"]);
    });

    it("rechaza un instructions que no es texto", async () => {
      const { service } = makeService();
      await expect(
        service.update(ORG, { payments: { instructions: 42 } } as any),
      ).rejects.toThrow(/texto/);
    });

    it("corta el texto a 2000 caracteres", async () => {
      const { service } = makeService();
      const saved = await service.update(ORG, {
        payments: { instructions: "x".repeat(2500) },
      });
      expect(saved.payments.instructions).toHaveLength(2000);
    });

    it("trae un mensaje de cobro por defecto con las tres variables", async () => {
      const { service } = makeService();
      const settings = await service.get(ORG);
      expect(settings.payments.collectionMessage).toContain("{{cliente}}");
      expect(settings.payments.collectionMessage).toContain("{{monto}}");
      expect(settings.payments.collectionMessage).toContain("{{metodo_pago}}");
    });

    it("persiste el mensaje de cobro editado y conserva las instrucciones", async () => {
      const { service } = makeService();
      await service.update(ORG, {
        payments: { instructions: "Pago Móvil 0414" },
      });
      const saved = await service.update(ORG, {
        payments: { collectionMessage: "Hola {{cliente}}: deben {{monto}}" },
      });
      expect(saved.payments.collectionMessage).toBe(
        "Hola {{cliente}}: deben {{monto}}",
      );
      expect(saved.payments.instructions).toBe("Pago Móvil 0414");
    });

    it("rechaza collectionMessage que no es texto y lo corta a 1000", async () => {
      const { service } = makeService();
      await expect(
        service.update(ORG, { payments: { collectionMessage: 42 } } as any),
      ).rejects.toThrow(/texto/);
      const saved = await service.update(ORG, {
        payments: { collectionMessage: "x".repeat(1500) },
      });
      expect(saved.payments.collectionMessage).toHaveLength(1000);
    });

    it("usa Pago Móvil como método principal por defecto y permite cambiarlo", async () => {
      const { service } = makeService();
      const initial = await service.get(ORG);
      expect(initial.payments.primaryCode).toBe("PAGO_MOVIL");

      const saved = await service.update(ORG, {
        payments: { primaryCode: "  ZELLE  " },
      });
      expect(saved.payments.primaryCode).toBe("ZELLE");
    });

    it("rechaza un primaryCode vacío o que no es texto", async () => {
      const { service } = makeService();
      await expect(
        service.update(ORG, { payments: { primaryCode: "   " } }),
      ).rejects.toThrow(/texto/);
      await expect(
        service.update(ORG, { payments: { primaryCode: 42 } } as any),
      ).rejects.toThrow(/texto/);
    });

    it("persiste los datos específicos por método de pago (details)", async () => {
      const { service } = makeService();
      const saved = await service.update(ORG, {
        payments: {
          details: {
            PAGO_MOVIL: "Banesco · 0414-1234567 · V-12345678",
            USDT_BINANCE: "Binance Pay ID: 12345678",
          },
        },
      });
      expect(saved.payments.details?.PAGO_MOVIL).toBe(
        "Banesco · 0414-1234567 · V-12345678",
      );
      expect(saved.payments.details?.USDT_BINANCE).toBe(
        "Binance Pay ID: 12345678",
      );
    });

    it("rechaza un details que no es objeto o contiene valores no-texto", async () => {
      const { service } = makeService();
      await expect(
        service.update(ORG, { payments: { details: "invalid" } } as any),
      ).rejects.toThrow(/objeto/);
      await expect(
        service.update(ORG, {
          payments: { details: { PAGO_MOVIL: 123 } },
        } as any),
      ).rejects.toThrow(/texto/);
    });
  });

  describe("cashea alliance settings", () => {
    it("updates cashea allianceType, commissions and defaults", async () => {
      const { service } = makeService();

      const saved = await service.update(ORG, {
        cashea: {
          allianceType: "EXPRESS",
          baseCommissionPercent: 4.5,
          expressCommissionPercent: 2.5,
          defaultDownPaymentPercent: 50,
          defaultInstallments: 3,
          settlementDayOfWeek: 4,
        },
      });

      expect(saved.cashea.allianceType).toBe("EXPRESS");
      expect(saved.cashea.baseCommissionPercent).toBe(4.5);
      expect(saved.cashea.expressCommissionPercent).toBe(2.5);
      expect(saved.cashea.defaultDownPaymentPercent).toBe(50);
      expect(saved.cashea.defaultInstallments).toBe(3);
      expect(saved.cashea.settlementDayOfWeek).toBe(4);
    });

    it("rejects invalid cashea alliance type", async () => {
      const { service } = makeService();

      await expect(
        service.update(ORG, {
          cashea: { allianceType: "INVALID" as any },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("rejects commission greater than 50", async () => {
      const { service } = makeService();

      await expect(
        service.update(ORG, {
          cashea: { baseCommissionPercent: 60 },
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("mergeTenantSettings", () => {
    it("never lets a partial patch wipe an untouched sibling", async () => {
      const { service } = makeService();

      const first = await service.update(ORG, {
        fulfillment: { coordination: "PHONE" },
      });
      expect(first.fulfillment.coordination).toBe("PHONE");
      expect(first.fulfillment.enabledTypes).toEqual(
        DEFAULT_TENANT_SETTINGS.fulfillment.enabledTypes,
      );

      const second = await service.update(ORG, {
        fulfillment: { enabledTypes: ["PICKUP"] },
      });
      expect(second.fulfillment.coordination).toBe("PHONE");
      expect(second.fulfillment.enabledTypes).toEqual(["PICKUP"]);
    });
  });
});
