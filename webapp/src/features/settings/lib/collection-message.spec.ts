import { describe, expect, it } from "vitest";
import {
  COLLECTION_MESSAGE_PREVIEW_DATA,
  DEFAULT_COLLECTION_MESSAGE,
  formatCollectionAmount,
  renderCollectionMessage,
} from "./collection-message";

describe("collection message template", () => {
  it("ships a default template with the three variables", () => {
    expect(DEFAULT_COLLECTION_MESSAGE).toContain("{{cliente}}");
    expect(DEFAULT_COLLECTION_MESSAGE).toContain("{{monto}}");
    expect(DEFAULT_COLLECTION_MESSAGE).toContain("{{metodo_pago}}");
  });

  it("renders the amount in USD and bolívares", () => {
    const amount = formatCollectionAmount(25, 930);
    expect(amount).toContain("$25.00");
    expect(amount).toContain("Bs");
    expect(amount).toMatch(/23[.,]250/);
  });

  it("replaces the three variables with the provided data", () => {
    const rendered = renderCollectionMessage(
      "Hola {{cliente}}: debes {{monto}} por {{metodo_pago}}.",
      COLLECTION_MESSAGE_PREVIEW_DATA,
    );

    expect(rendered).toContain("María Pérez");
    expect(rendered).toContain("$25.00");
    expect(rendered).toContain("Bs");
    expect(rendered).toContain("Pago Móvil");
    expect(rendered).not.toContain("{{");
  });

  it("also accepts single-brace variables and keeps unknown placeholders", () => {
    const rendered = renderCollectionMessage(
      "Hola {cliente}, total {monto}. {{otra}}",
      COLLECTION_MESSAGE_PREVIEW_DATA,
    );

    expect(rendered).toContain("Hola María Pérez");
    expect(rendered).toContain("{{otra}}");
  });

  it("renders the default template cleanly", () => {
    const rendered = renderCollectionMessage(
      DEFAULT_COLLECTION_MESSAGE,
      COLLECTION_MESSAGE_PREVIEW_DATA,
    );
    expect(rendered).not.toContain("{{");
    expect(rendered).toContain("Pago Móvil");
  });
});
