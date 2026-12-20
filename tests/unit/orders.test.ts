import { describe, expect, it } from "vitest";
import { canConfirm, canDeliver, money, orderInput, parisDay } from "../../lib/orders/rules";
import { columns, csvOrder, csvTemplate, parseCsv } from "../../lib/orders/csv";

describe("COD order rules", () => {
  it("keeps monetary precision and rejects negative, zero COD and over-precision", () => {
    expect(money("00124,5", "Montant", true)).toBe("124.50");
    expect(money("999999999999.99", "Montant", true)).toBe("999999999999.99");
    expect(money("0", "Prix", false)).toBe("0.00");
    for (const invalid of ["0", "-1", "1.234", "1e3", "9999999999999"]) {
      expect(() => money(invalid, "Montant", true)).toThrow();
    }
  });

  it("accepts multiple lines and rejects invalid quantities and missing lines", () => {
    const base = { name: "Salma Exemple", phone: "+212 600 000 001", city: "Rabat", address: "12 rue Exemple", codAmount: "25" };
    const items = [{ label: "Tasse", quantity: "2", unitPrice: "12.50" }, { label: "Échantillon", quantity: 1, unitPrice: "0" }];
    expect(orderInput({ ...base, items }).customer.phone).toBe("+212600000001");
    expect(orderInput({ ...base, items }).items).toHaveLength(2);
    expect(() => orderInput({ ...base, items: [] })).toThrow("lignes");
    expect(() => orderInput({ ...base, items: [{ ...items[0], quantity: 0 }] })).toThrow("quantité");
    expect(() => orderInput({ ...base, phone: "0000000000", items })).toThrow("Téléphone invalide");
    expect(() => orderInput({ ...base, phone: "+00 000 000 00", items })).toThrow("Téléphone invalide");
  });

  it("separates final confirmation and delivery states", () => {
    expect(canConfirm("TO_PROCESS", "CONFIRMED")).toBe(true);
    expect(canConfirm("PENDING", "NO_ANSWER")).toBe(true);
    expect(canConfirm("CONFIRMED", "CANCELLED")).toBe(false);
    expect(canDeliver("SHIPPED", "DELIVERED")).toBe(true);
    expect(canDeliver("FAILED", "RETURNED")).toBe(true);
    expect(canDeliver("DELIVERED", "IN_TRANSIT")).toBe(false);
  });

  it("uses Paris calendar days across daylight saving changes", () => {
    expect(parisDay("2026-03-29").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(parisDay("2026-03-29", true).toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect(() => parisDay("2026-02-30")).toThrow();
  });
});

describe("CSV orders", () => {
  it("round-trips the downloadable template and tracks quoted multiline records", () => {
    const [example] = parseCsv(csvTemplate());
    expect(csvOrder(example.cells).items).toEqual([{ label: "Coffret", quantity: 2, unitPrice: "124.50" }]);
    const data = csvTemplate().trimEnd().slice(0, -2) + '"Première\nSeconde"\n"ABC";X';
    const records = parseCsv(data);
    expect(records.map((row) => row.rowNumber)).toEqual([2, 3]);
    expect(records[0].cells[8]).toContain("\n");
    expect(() => csvOrder(records[1].cells)).toThrow("colonnes");
  });

  it("rejects unexpected columns and malformed CSV framing", () => {
    expect(() => parseCsv("produit;montant\na;1")).toThrow("En-tête");
    expect(() => parseCsv(columns.join(";") + '\n"non fermé')).toThrow();
  });
});
