import View from "./view";
import { OFFLINE_ARTICLES } from "@/lib/articles-offline";

// The article is client-rendered (see view.tsx). The bundled guides let the static export
// (GitHub Pages build, D30) emit one page per guide; a server deployment renders other slugs on demand.
export function generateStaticParams() { return [...new Set(OFFLINE_ARTICLES.map((a) => a.slug))].map((slug) => ({ slug })); }

export default function Page() { return <View />; }
