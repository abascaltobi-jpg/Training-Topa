// Logo de Training Topa: dos T.
export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const box = { sm: "h-7 w-7 text-[13px] rounded-md", md: "h-8 w-8 text-sm rounded-lg", lg: "h-9 w-9 text-base rounded-lg" }[size];
  return (
    <span className={`grid shrink-0 place-items-center bg-accent font-black tracking-[-0.12em] text-on-accent ${box}`} aria-hidden="true">
      <span className="-ml-[0.12em]">TT</span>
    </span>
  );
}
