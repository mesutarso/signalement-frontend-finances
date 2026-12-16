import { readBytes } from "@/lib/api";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await context.params;
  const photo = await readBytes(`/api/reports/${id}/photos/${photoId}`);
  if (!photo || !["image/png", "image/jpeg", "image/webp"].includes(photo.contentType)) {
    return new Response(null, { status: 404 });
  }
  return new Response(photo.body, {
    headers: {
      "content-type": photo.contentType,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "private, no-store",
    },
  });
}
