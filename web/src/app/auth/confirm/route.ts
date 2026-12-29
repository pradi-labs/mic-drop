import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { afterSignIn } from "@/lib/firstTake";
import { createClient } from "@/lib/supabase/server";

// The magic link lands here. Two shapes are handled:
// - ?token_hash=...&type=email : works even if the link opens in another browser
//   (needs the email template change in docs/setup.md).
// - ?code=... : Supabase's default link; only works in the browser that asked for it. Anywhere
//   else the sign-in screen asks for the code from the same email (SignInForm).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await createClient();

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    return NextResponse.redirect(error ? `${origin}/signin?error=expired` : `${origin}${await afterSignIn(supabase, data.user?.id)}`);
  }
  if (code) {
    // Fails in any browser but the one that asked (Safari, for the home screen app), which
    // then gets pointed at the code in the same email.
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    return NextResponse.redirect(error ? `${origin}/signin?error=elsewhere` : `${origin}${await afterSignIn(supabase, data.user?.id)}`);
  }
  return NextResponse.redirect(`${origin}/signin?error=expired`);
}
