/**
 * Ambient page background: deep navy base, slow aurora glows and a faint grid.
 * Fixed and non-interactive — it sits behind every section.
 */
export function Background() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_55%_at_50%_-10%,rgba(124,58,237,0.26),transparent_70%)]" />

      <div className="animate-aurora absolute -top-48 left-1/2 h-[34rem] w-[56rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(124,58,237,0.3),transparent)] blur-3xl" />
      <div className="animate-aurora absolute -end-40 top-28 h-[30rem] w-[38rem] rounded-full bg-[radial-gradient(closest-side,rgba(37,99,235,0.26),transparent)] blur-3xl [animation-delay:-6s]" />
      <div className="animate-aurora absolute -start-48 top-[42rem] h-[32rem] w-[40rem] rounded-full bg-[radial-gradient(closest-side,rgba(56,189,248,0.1),transparent)] blur-3xl [animation-delay:-11s]" />

      <div className="bg-grid absolute inset-0" />
      <div className="to-ink-950/85 absolute inset-0 bg-gradient-to-b from-transparent via-transparent" />
    </div>
  );
}
