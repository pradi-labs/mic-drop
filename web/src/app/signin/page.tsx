import { Suspense } from "react";
import { MicIcon } from "@/components/MicIcon";
import { OnboardingProgress } from "@/components/OnboardingProgress";
import { SignInForm } from "./SignInForm";

// Design: design/screens/Onb-1-SignIn.html, Onb-1b-CheckEmail.html, Edge-LinkExpired.html
export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <OnboardingProgress step={1} />
      <div className="flex-1" />
      <div className="flex flex-col gap-[18px]">
        <div className="flex items-center gap-2.5">
          <span className="flex size-11 items-center justify-center rounded-full bg-spotlight">
            <MicIcon size={30} color="#1C1A20" />
          </span>
          <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.01em]">
            Mic Drop
          </span>
        </div>
        <h1 className="font-display text-[36px] font-medium leading-[1.15] tracking-[-0.01em]">
          A fitness tracker for your voice.
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">
          Record a minute a day. Get five scores. Fix one thing a week.
        </p>
      </div>
      <div className="flex-1" />
      <Suspense>
        <SignInForm />
      </Suspense>
    </main>
  );
}
