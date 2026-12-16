import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// The sign-in link lands here: /auth/handoff/<key>?code=...
// - Opened in the browser that asked for it (a laptop, or the phone's own browser): the code is
//   exchanged here, as /auth/confirm does.
// - Opened anywhere else (on iPhone, Safari, when the home screen app asked: they keep separate
//   cookies): this browser can't use the code, so it's left under the key for the app that asked,
//   which is waiting on "Check your email" and signs itself in (SignInForm, migration
//   20261216010000_sign_in_handoffs.sql).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ nonce: string }> },
) {
  const { nonce } = await params;
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (!code || !/^[0-9a-f]{64}$/.test(nonce)) {
    return NextResponse.redirect(`${origin}/signin?error=expired`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (!error) return NextResponse.redirect(`${origin}/`);

  const { error: putError } = await supabase.rpc("handoff_put", {
    p_nonce: nonce,
    p_code: code,
  });
  return NextResponse.redirect(
    putError ? `${origin}/signin?error=expired` : `${origin}/auth/opened`,
  );
}
