// The Stage screen's wall: warm paper with a soft spotlight glow up top (design v2, Stage-Today).
export function Backdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          "radial-gradient(ellipse 260px 360px at 50% 20%, var(--stage-spot), rgba(255,240,205,0) 70%), linear-gradient(180deg, var(--stage-wall), var(--stage-wall-2))",
      }}
    />
  );
}
