export type PwaRegistrationContext = {
  hostname: string;
  search: string;
  production: boolean;
  inIframe: boolean;
  delegatedPreviewHostname?: string | null;
};

const previewPlatformDomains = /\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/;
const previewLabel = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const developmentProjectLabel = /^project--[a-z0-9-]+-dev$/;

export function shouldRegisterPwa(context: PwaRegistrationContext): boolean {
  const hostname = context.hostname.toLowerCase();
  const firstLabel = hostname.split(".")[0] ?? "";

  if (!context.production || context.inIframe || new URLSearchParams(context.search).get("sw") === "off") {
    return false;
  }

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === context.delegatedPreviewHostname?.toLowerCase()
  ) {
    return false;
  }

  if (previewPlatformDomains.test(hostname) && previewLabel.test(firstLabel)) {
    return false;
  }

  if (previewPlatformDomains.test(hostname) && developmentProjectLabel.test(firstLabel)) {
    return false;
  }

  if (
    hostname === "lovableproject.com" ||
    hostname.endsWith(".lovableproject.com") ||
    hostname === "lovableproject-dev.com" ||
    hostname.endsWith(".lovableproject-dev.com") ||
    hostname === "beta.lovable.dev" ||
    hostname.endsWith(".beta.lovable.dev")
  ) {
    return false;
  }

  return true;
}