export function safeNextPath(value: string | undefined) {
  if (!value || !/^\/(?:accueil|demarrage|rejoindre|espaces|administration|invitation|boutiques(?:\/[a-zA-Z0-9_-]+)?|mes-commandes(?:\/SF-[A-F0-9]{32})?|livreur\/[a-zA-Z0-9_-]+|agent\/[a-zA-Z0-9_-]+(?:\/commandes(?:\/[a-zA-Z0-9_-]+)?)?|espace\/[a-zA-Z0-9_-]+(?:\/gestion|\/livraisons|\/pilotage|\/messages|\/notifications|\/finances(?:\/[a-zA-Z0-9_-]+)?|\/boutiques\/[a-zA-Z0-9_-]+|\/commandes(?:\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?)?)?)$/.test(value)) {
    return "/accueil";
  }
  return value;
}
