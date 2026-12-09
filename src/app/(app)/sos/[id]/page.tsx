import View from "./view";

// The page itself is client-rendered (see view.tsx). One placeholder param lets the static export
// (GitHub Pages build, D30) emit this route; on a server deployment every other id renders on demand.
export function generateStaticParams() { return [{ id: "_" }]; }

export default function Page() { return <View />; }
