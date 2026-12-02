export function safeNextPath(value: string | undefined) {
  if (!value || value.includes("\\") || !/^\/(?:accueil|demarrage|espaces|administration|invitation|(?:espace|agent)\/[a-zA-Z0-9_-]+)$/.test(value)) {
    return "/accueil";
  }
  return value;
}
