import { PLATFORM_URL } from "./docsHost";

/** Local Vite does not serve the hosting platform's asset endpoint. */
export function assetUrl(path: string): string {
  return import.meta.env.DEV && path.startsWith("/__l5e/assets-v1/") ? `${PLATFORM_URL}${path}` : path;
}