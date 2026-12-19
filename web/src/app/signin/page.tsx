import { Suspense } from "react";
import { OnboardingProgress } from "@/components/OnboardingProgress";
import { SignInForm } from "./SignInForm";
import { SignInHero } from "./SignInHero";

// Design: design/screens/Onb-1-SignIn.html, Onb-1b-CheckEmail.html, Edge-LinkExpired.html
export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <OnboardingProgress step={1} />
      <div className="flex-1" />
      <Suspense fallback={<div className="min-h-[200px]" />}>
        <SignInHero />
      </Suspense>
      <div className="flex-1" />
      <Suspense>
        <SignInForm />
      </Suspense>
    </main>
  );
}
