import { OrderInputError, orderInput } from "./rules";

export const columns = ["reference_externe", "nom", "telephone", "email", "adresse", "ville", "montant_cod", "produits_json", "note"] as const;
type CsvRow = { rowNumber: number; cells: string[] };

export function parseCsv(input: string): CsvRow[] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = text.slice(0, text.indexOf("\n") === -1 ? undefined : text.indexOf("\n"));
  const separator = first.includes(";") ? ";" : ",";
  const records: CsvRow[] = [];
  let field = "", cells: string[] = [], state: "plain" | "quote" | "closed" = "plain";
  // Row numbers are logical CSV records, including the header.
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? "\n";
    if (state === "quote") {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else state = "closed";
    } else if (ch === separator || ch === "\n") {
      cells.push(field);
      field = "";
      state = "plain";
      if (ch === "\n") {
        if (i < text.length || cells.some(Boolean) || cells.length > 1) records.push({ rowNumber: records.length + 1, cells });
        cells = [];
      }
    } else if (ch === '"' && state === "plain" && !field) state = "quote";
    else if (state === "closed" || ch === '"') throw new OrderInputError("Guillemets CSV invalides.");
    else field += ch;
  }
  if (state === "quote") throw new OrderInputError("Champ CSV sans guillemet fermant.");
  const header = records.shift()?.cells.map((cell) => cell.trim());
  if (header?.length !== columns.length || !columns.every((key, index) => header[index] === key)) {
    throw new OrderInputError("En-tête CSV incorrect. Utilisez le modèle SellFlow.");
  }
  if (!records.length || records.length > 250) throw new OrderInputError("Le CSV doit contenir entre 1 et 250 lignes.");
  return records;
}

export function csvOrder(cells: string[]) {
  if (cells.length !== columns.length) throw new OrderInputError("Nombre de colonnes incorrect.");
  const [externalReference, name, phone, email, address, city, codAmount, products, internalNote] = cells;
  let items: unknown;
  try { items = JSON.parse(products); } catch { throw new OrderInputError("La colonne produits_json contient du JSON invalide."); }
  return orderInput({ externalReference, name, phone, email, address, city, codAmount, items, internalNote });
}

export function csvTemplate() {
  const sample = ["DEMO-001", "Salma Exemple", "+212600000001", "", "12 rue Exemple", "Rabat", "249.00",
    JSON.stringify([{ label: "Coffret", quantity: 2, unitPrice: "124.50" }]), ""];
  return "\uFEFF" + columns.join(";") + "\r\n" + sample.map((value) => '"' + value.replaceAll('"', '""') + '"').join(";") + "\r\n";
}
