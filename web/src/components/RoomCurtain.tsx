// The Green Room's velvet curtain (#136), behind the top of its home and of rehearsal prep:
// twelve soft folds, a warm glow in the middle, and a gold hem.
export function RoomCurtain() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 border-b-[3px] border-gold"
      style={{
        background:
          "radial-gradient(ellipse 70% 70% at 50% 45%, rgba(255,233,184,0.28), rgba(0,0,0,0.35)), repeating-linear-gradient(90deg, var(--room-dark) 0, var(--room) 4.1667%, var(--room-dark) 8.3333%)",
      }}
    />
  );
}
