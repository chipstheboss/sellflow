export function safeNextPath(value: string | undefined) {
  if (!value || !/^\/(?:accueil|demarrage|espaces|administration|invitation|agent\/[a-zA-Z0-9_-]+(?:\/commandes(?:\/[a-zA-Z0-9_-]+)?)?|espace\/[a-zA-Z0-9_-]+(?:\/gestion|\/livraisons|\/boutiques\/[a-zA-Z0-9_-]+|\/commandes(?:\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?)?)?)$/.test(value)) {
    return "/accueil";
  }
  return value;
}
