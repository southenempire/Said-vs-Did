// Odometer number from the design: digits roll into place, other characters stay put.
// Pure CSS, so it works in server components. Screen readers get the plain text.
export function Odo({ text, delay = 0.3 }: { text: string; delay?: number }) {
  let k = 0;
  return (
    <span className="odo">
      <span className="sr-only">{text}</span>
      {Array.from(text).map((ch, i) => {
        if (!/[0-9]/.test(ch)) return <span key={i} className="odc" aria-hidden="true">{ch === " " ? "\u00a0" : ch}</span>;
        const d = `${(delay + 0.08 * k++).toFixed(2)}s`;
        return (
          <span key={i} className="odc" aria-hidden="true">
            <span className="ods" style={{ ["--to" as string]: `-${Number(ch) * 10}%`, ["--d" as string]: d }}>
              {"0123456789".split("").map((n) => <span key={n}>{n}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Word-by-word masked reveal used for headlines in the design. */
export function Words({ text, start = 0.08, step = 0.06 }: { text: string; start?: number; step?: number }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <span key={i}>
          <span className="w"><span style={{ ["--d" as string]: `${(start + i * step).toFixed(2)}s` }}>{w}</span></span>{" "}
        </span>
      ))}
    </>
  );
}
