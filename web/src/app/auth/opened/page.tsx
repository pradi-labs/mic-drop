import { MicIcon } from "@/components/MicIcon";

// Where a sign-in link ends up when it opened outside the app that asked for it: on iPhone,
// Safari, when the link was asked for in the home screen app. That app signs itself in.
export default function Opened() {
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-4 px-6 pb-10">
      <span className="flex size-11 items-center justify-center rounded-full bg-spotlight">
        <MicIcon size={30} color="#1C1A20" />
      </span>
      <h1 className="font-display text-[28px] font-medium leading-[1.2]">
        Go back to Mic Drop
      </h1>
      <p className="text-[15px] leading-normal text-ink-2">
        Open Mic Drop from your home screen. It signs you in on its own, within
        a few seconds.
      </p>
      <p className="text-[13px] leading-normal text-ink-2">
        You can close this page.
      </p>
    </main>
  );
}
