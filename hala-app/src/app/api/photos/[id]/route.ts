import { currentUser } from "@/lib/auth/session";
import { dataPaths, getDb } from "@/lib/db";
import { NotFound } from "@/lib/errors";
import { readPhoto } from "@/lib/services/photos";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  try {
    const { data, mime } = await readPhoto(getDb(), dataPaths().photos, user, (await params).id);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    if (e instanceof NotFound) return new Response(null, { status: 404 });
    throw e;
  }
}
