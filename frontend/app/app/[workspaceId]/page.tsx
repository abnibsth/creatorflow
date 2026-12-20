import { redirect } from "next/navigation";
import { Suspense } from "react";

async function RedirectToOverview({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}): Promise<never> {
  const { workspaceId } = await params;
  return redirect(`/app/${workspaceId}/overview`);
}

export default function WorkspaceIndexPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <RedirectToOverview params={params} />
    </Suspense>
  );
}
