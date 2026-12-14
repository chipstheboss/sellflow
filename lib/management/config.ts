export const storeLogoLimit = 256 * 1024;

export const templateChannels = ["EMAIL", "SMS"] as const;
export const templateKinds = ["CONFIRMATION", "REMINDER", "THANK_YOU"] as const;
export type TemplateChannel = (typeof templateChannels)[number];
export type TemplateKind = (typeof templateKinds)[number];

export const templateLabels = {
  CONFIRMATION: "Demande de confirmation",
  REMINDER: "Relance",
  THANK_YOU: "Remerciement après livraison",
};

export const templateVariables = ["customerName", "reference", "storeName", "codAmount"] as const;

export function withConfirmationOrderDetails(body: string) {
  const missingDetails = [
    /\{\{\s*storeName\s*\}\}/.test(body) ? null : "Boutique : {{storeName}}",
    /\{\{\s*reference\s*\}\}/.test(body) ? null : "Référence : {{reference}}",
  ].filter((detail) => detail !== null);

  return missingDetails.length ? body + "\n\n" + missingDetails.join("\n") : body;
}

export const defaultTemplateBodies = {
  CONFIRMATION: "Bonjour {{customerName}}, confirmez votre commande {{reference}} auprès de {{storeName}} via ce lien : {{confirmationLink}}",
  REMINDER: "Bonjour {{customerName}}, votre réponse est attendue pour la commande {{reference}} : {{confirmationLink}}",
  THANK_YOU: "Bonjour {{customerName}}, merci pour votre commande {{reference}} auprès de {{storeName}}.",
};
