export const rules = [
  { key: "confirmation", trigger: "ORDER_CREATED", action: "SEND_CONFIRMATION", name: "Demande de confirmation", delayMinutes: 0, active: true, message: true },
  { key: "reminder", trigger: "NO_ANSWER", action: "SEND_REMINDER", name: "Relance sans réponse", delayMinutes: 1440, active: true, message: true },
  { key: "assignment", trigger: "NO_ANSWER", action: "ASSIGN_AGENT", name: "Affectation à un agent", delayMinutes: 2880, active: true, message: false },
  { key: "ready", trigger: "ORDER_CONFIRMED", action: "MARK_READY_TO_SHIP", name: "Prête à expédier", delayMinutes: 0, active: true, message: false },
  { key: "confirmed", trigger: "ORDER_CONFIRMED", action: "NOTIFY_MERCHANT", name: "Notifier la confirmation", delayMinutes: 0, active: true, message: false },
  { key: "cancelled", trigger: "ORDER_CANCELLED", action: "NOTIFY_MERCHANT", name: "Notifier l’annulation", delayMinutes: 0, active: true, message: false },
  { key: "thanks", trigger: "ORDER_DELIVERED", action: "SEND_THANK_YOU", name: "Remercier après livraison", delayMinutes: 0, active: false, message: true },
] as const;

export const automationPurpose = "ORDER_AUTOMATION";
export const confirmationPurpose = "ORDER_CONFIRMATION";
export const retryDelay = (attempt: number) => Math.min(60, 2 ** attempt) * 1000;

export function willExecute(trigger: string, confirmation: string, delivery: string, hasShipment: boolean, action: string) {
  switch (trigger) {
    case "ORDER_CREATED": return confirmation === "TO_PROCESS" || confirmation === "PENDING";
    case "NO_ANSWER": return confirmation === "PENDING";
    case "ORDER_CONFIRMED":
      return confirmation === "CONFIRMED" && (action !== "MARK_READY_TO_SHIP" || (!hasShipment && delivery === "NOT_SHIPPED"));
    case "ORDER_CANCELLED": return confirmation === "CANCELLED";
    case "ORDER_DELIVERED": return delivery === "DELIVERED";
    default: return false;
  }
}
