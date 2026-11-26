import { Avatar, Tooltip } from "antd";

const PALETTE = ["#0E4D49", "#EB5E28", "#2456B8", "#6B3FC4", "#1F7A45", "#B5461A", "#135A54"];

// The API sends null (not undefined) for a missing name, so the default
// parameter alone is not enough.
const initials = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase() || "?";

const colorFor = (seed) => PALETTE[Math.abs(Number(seed) || String(seed).length) % PALETTE.length];

export function StudentAvatar({ name, image, id, size = 28 }) {
  return (
    <Avatar size={size} src={image || undefined} style={{ background: colorFor(id ?? name), fontSize: size * 0.38 }}>
      {initials(name)}
    </Avatar>
  );
}

export function AvatarStack({ people = [], total, max = 3 }) {
  const shown = people.slice(0, max);
  const extra = (total ?? people.length) - shown.length;
  if (!shown.length) return null;
  return (
    <div className="flex items-center">
      {shown.map((p, i) => (
        <Tooltip key={p.student_id ?? i} title={p.name}>
          <span className={i ? "-ml-2 inline-flex" : "inline-flex"} style={{ borderRadius: "50%", boxShadow: "0 0 0 2px #fff" }}>
            <StudentAvatar name={p.name} image={p.image} id={p.student_id} size={22} />
          </span>
        </Tooltip>
      ))}
      {extra > 0 && (
        <span className="-ml-2 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-slate-100 px-1 text-[10px] font-bold text-slate-600 ring-2 ring-white">
          +{extra}
        </span>
      )}
    </div>
  );
}
