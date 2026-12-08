export const PLACE_KINDS = ["safe_place", "shop", "pharmacy", "hospital", "police", "campus_security", "ngo", "other"] as const;
export const ISSUE_CATEGORIES = ["poor_lighting", "broken_streetlight", "unsafe_footpath", "no_shelter", "other"] as const;

/** Re-encode a photo through a canvas: drops EXIF (including GPS) and caps size. Returns a JPEG blob. */
export async function stripAndShrink(file: File, maxSide = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.8));
}
