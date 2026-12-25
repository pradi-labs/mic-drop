import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { PrepScreen } from "./PrepScreen";

// Rehearsal prep (#136). The talk is kept in the browser, under the person's id.
export default function PrepPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithUser />
    </Suspense>
  );
}

async function WithUser() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  return <PrepScreen userId={claims?.claims?.sub ?? ""} />;
}
