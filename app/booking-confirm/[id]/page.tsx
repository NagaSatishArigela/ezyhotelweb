import { redirect } from "next/navigation";

/** Old confirmation links: the pass replaces this page. */
export default async function OldConfirmPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/pass/${encodeURIComponent(id)}`);
}
