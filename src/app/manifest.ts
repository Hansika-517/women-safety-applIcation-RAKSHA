import type { MetadataRoute } from "next";
import { withBase } from "@/lib/base-path";

// Required for the static export (GitHub Pages build).
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RAKSHA",
    short_name: "RAKSHA",
    description: "Safety. Support. Solidarity. One-tap SOS to the people you trust.",
    start_url: withBase("/home"),
    scope: withBase("/"),
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#1F1B3A",
    orientation: "portrait",
    categories: ["lifestyle", "utilities"],
    icons: [
      { src: withBase("/icons/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: withBase("/icons/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: withBase("/icons/maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Shortcut opens the SOS countdown (still cancellable). No personal data is shown before sign-in.
    shortcuts: [
      { name: "SOS", short_name: "SOS", url: withBase("/home?sos=1"), icons: [{ src: withBase("/icons/icon-192.png"), sizes: "192x192" }] },
      { name: "Emergency numbers", short_name: "112", url: withBase("/emergency"), icons: [{ src: withBase("/icons/icon-192.png"), sizes: "192x192" }] },
    ],
  };
}
