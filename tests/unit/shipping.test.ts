import { describe, expect, it } from "vitest";
import { carrierCsv, deliveryTargets, trackingUrl } from "../../lib/orders/shipping";

describe("manual shipping", () => {
  it("allows only the ordinary shipment transitions", () => {
    expect(deliveryTargets("NOT_SHIPPED")).toEqual(["SHIPPED"]);
    expect(deliveryTargets("SHIPPED")).toEqual(["IN_TRANSIT", "DELIVERED", "FAILED"]);
    expect(deliveryTargets("IN_TRANSIT")).toEqual(["DELIVERED", "FAILED"]);
    expect(deliveryTargets("FAILED")).toEqual(["IN_TRANSIT", "RETURNED"]);
    expect(deliveryTargets("DELIVERED")).toEqual([]);
    expect(deliveryTargets("RETURNED")).toEqual([]);
  });

  it("only corrects final states and preserves the shipment", () => {
    expect(deliveryTargets("SHIPPED", true)).toEqual([]);
    expect(deliveryTargets("DELIVERED", true)).toEqual(["SHIPPED", "IN_TRANSIT", "FAILED", "RETURNED"]);
    expect(deliveryTargets("RETURNED", true)).toContain("DELIVERED");
    expect(deliveryTargets("RETURNED", true)).not.toContain("NOT_SHIPPED");
  });

  it("quotes addresses and neutralizes spreadsheet formulas", () => {
    const csv = carrierCsv([["SF-1", "  =1+2", "+212600123456", 'Rue "Atlas"; appt 2', "Rabat", "125.75"]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"SF-1";"'  =1+2";"'+212600123456";"Rue ""Atlas""; appt 2";"Rabat";"125.75"\r\n`);
  });

  it("encodes tracking numbers and accepts only safe carrier links", () => {
    expect(trackingUrl("https://carrier.example/?id={trackingNumber}", "SF/& 1", null))
      .toEqual({ url: "https://carrier.example/?id=SF%2F%26%201", tracking: true });
    expect(trackingUrl("https://{trackingNumber}.example/", "x", "https://carrier.example"))
      .toEqual({ url: "https://carrier.example/", tracking: false });
    expect(trackingUrl("javascript:{trackingNumber}", "x", "https://user:password@carrier.example")).toBeNull();
  });
});
