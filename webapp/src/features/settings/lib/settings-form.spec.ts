import { describe, expect, it } from "vitest";
import {
  applySettingsPatch,
  patchAgency,
  patchBookingEnabled,
  patchCashShiftControl,
  patchCoordination,
  patchCurrency,
  patchDeliveryEnabled,
  patchDeliveryFee,
  patchFulfillmentType,
  patchInventoryUseRawMaterials,
  patchInventoryUseServices,
  patchRoutesEnabled,
  toggleListValue,
} from "./settings-form";
import type { TenantSettings } from "../types/tenant-settings.type";

const base: TenantSettings = {
  cash: { shiftControl: true },
  currencies: {
    showUSD: true,
    showVES: true,
    showUSDT: true,
    showBCV: true,
    showEUR: false,
  },
  fulfillment: {
    enabledTypes: ["PICKUP", "DELIVERY", "SHIPPING"],
    coordination: "WHATSAPP",
  },
  shipping: { enabledAgencies: ["ZOOM", "MRW"] },
  delivery: { enabled: true, feeUSD: 3.5 },
  routes: { enabled: false },
  returns: { reasons: ["Solo lo estaba probando"] },
  credit: {
    initialPaymentUSD: null,
    initialPercent: 0,
    cadence: "QUINCENAL",
    everyNDays: 15,
    monthlyDay: 1,
  },
  notifications: {
    lowStock: true,
    creditDue: true,
    orderReceived: true,
    saleCreated: false,
  },
  payments: {
    disabledCodes: [],
    instructions: "",
    collectionMessage: "Hola {{cliente}}",
    primaryCode: "PAGO_MOVIL",
  },
  purchases: { onlySupplierProducts: false },
  inventory: { useRawMaterials: false, useServices: false },
  storefront: { whatsapp: "" },
  booking: { enabled: false },
};

describe("settings-form (S4)", () => {
  describe("applySettingsPatch", () => {
    it("changes only the patched section", () => {
      const next = applySettingsPatch(base, patchRoutesEnabled(base, true));

      expect(next.routes.enabled).toBe(true);
      expect(next.cash).toEqual(base.cash);
      expect(next.delivery).toEqual(base.delivery);
      expect(next.fulfillment.enabledTypes).toEqual(
        base.fulfillment.enabledTypes,
      );
    });

    it("merges a partial section without dropping siblings", () => {
      const patch = patchCurrency(base, "showEUR", true);
      const next = applySettingsPatch(base, patch);

      expect(next.currencies.showEUR).toBe(true);
      expect(next.currencies.showUSD).toBe(true);
      expect(next.currencies.showVES).toBe(true);
    });
  });

  describe("boolean checks", () => {
    it("flips the cash shift control", () => {
      expect(patchCashShiftControl(base)).toEqual({
        cash: { shiftControl: false },
      });
      expect(
        patchCashShiftControl(applySettingsPatch(base, patchCashShiftControl(base))),
      ).toEqual({ cash: { shiftControl: true } });
    });

    it("toggles delivery and routes independently", () => {
      expect(patchDeliveryEnabled(base, false)).toEqual({
        delivery: { enabled: false },
      });
      expect(patchRoutesEnabled(base, true)).toEqual({
        routes: { enabled: true },
      });
    });

    it("never sends a negative delivery fee", () => {
      expect(patchDeliveryFee(-5)).toEqual({ delivery: { feeUSD: 0 } });
      expect(patchDeliveryFee(2.75)).toEqual({ delivery: { feeUSD: 2.75 } });
    });
  });

  describe("inventory raw materials (S2)", () => {
    it("flips the useRawMaterials flag", () => {
      expect(patchInventoryUseRawMaterials(base)).toEqual({
        inventory: { useRawMaterials: true },
      });
      const on = applySettingsPatch(
        base,
        patchInventoryUseRawMaterials(base),
      );
      expect(on.inventory.useRawMaterials).toBe(true);
      expect(on.purchases).toEqual(base.purchases);
      expect(
        patchInventoryUseRawMaterials(on),
      ).toEqual({ inventory: { useRawMaterials: false } });
    });

    it("merges the inventory section without dropping siblings", () => {
      const next = applySettingsPatch(base, {
        inventory: { useRawMaterials: true },
      });
      expect(next.inventory.useRawMaterials).toBe(true);
      expect(next.cash).toEqual(base.cash);
    });
  });

  describe("inventory services", () => {
    it("flips the useServices flag", () => {
      expect(patchInventoryUseServices(base)).toEqual({
        inventory: { useServices: true },
      });
      const on = applySettingsPatch(base, patchInventoryUseServices(base));
      expect(on.inventory.useServices).toBe(true);
      expect(on.inventory.useRawMaterials).toBe(false);
      expect(
        patchInventoryUseServices(on),
      ).toEqual({ inventory: { useServices: false } });
    });
  });

  describe("public booking", () => {
    it("flips the booking enabled flag", () => {
      expect(patchBookingEnabled(base)).toEqual({
        booking: { enabled: true },
      });
      const on = applySettingsPatch(base, patchBookingEnabled(base));
      expect(on.booking.enabled).toBe(true);
      expect(on.inventory).toEqual(base.inventory);
      expect(patchBookingEnabled(on)).toEqual({ booking: { enabled: false } });
    });
  });

  describe("list checks", () => {
    it("adds and removes a fulfillment type", () => {
      const off = patchFulfillmentType(base, "SHIPPING", false);
      const withoutShipping = applySettingsPatch(base, off);
      expect(withoutShipping.fulfillment.enabledTypes).toEqual([
        "PICKUP",
        "DELIVERY",
      ]);

      const on = patchFulfillmentType(withoutShipping, "SHIPPING", true);
      const back = applySettingsPatch(withoutShipping, on);
      expect(back.fulfillment.enabledTypes).toEqual([
        "PICKUP",
        "DELIVERY",
        "SHIPPING",
      ]);
    });

    it("enables and disables an agency without duplicates", () => {
      const off = patchAgency(base, "ZOOM", false);
      expect(applySettingsPatch(base, off).shipping.enabledAgencies).toEqual([
        "MRW",
      ]);

      const on = patchAgency(
        applySettingsPatch(base, off),
        "ZOOM",
        true,
      );
      const restored = applySettingsPatch(applySettingsPatch(base, off), on);
      expect(restored.shipping.enabledAgencies).toEqual(["MRW", "ZOOM"]);
      expect(toggleListValue(restored.shipping.enabledAgencies, "ZOOM")).toEqual([
        "MRW",
      ]);
    });

    it("replaces the coordination default", () => {
      expect(patchCoordination(base, "PHONE")).toEqual({
        fulfillment: { coordination: "PHONE" },
      });
    });
  });
});
