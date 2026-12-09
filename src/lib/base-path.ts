// Path prefix when RAKSHA is served from a sub-folder (the GitHub Pages build is served at
// /<repository-name>/, D30). Empty on a normal server deployment. next/link and the router add it
// automatically; plain <a>, metadata icons, the manifest and the service worker use withBase().
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const withBase = (path: string) => `${BASE_PATH}${path}`;
