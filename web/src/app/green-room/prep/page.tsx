import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { PrepScreen } from "./PrepScreen";

// Rehearsal prep (#136), with the talk and the person's scripts (docs/prd-marked-script.md).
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
