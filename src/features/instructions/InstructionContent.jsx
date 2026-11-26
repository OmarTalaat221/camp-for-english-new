import { Image } from "antd";
import DOMPurify from "dompurify";
import { FileText, Presentation } from "lucide-react";
import { fileNameOf, splitUrls } from "@/lib/media";

// Shows one instruction's content, by type. Used on the instructions screen
// and in the student profile.

// Rich text written by staff. Plain (older) text is escaped with its line
// breaks kept; HTML is sanitised before it's shown.
export const toSafeHtml = (value) => {
  if (!value) return "";
  if (/<\/?[a-z][\s\S]*>/i.test(value)) return DOMPurify.sanitize(value, { ADD_ATTR: ["target"] });
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br />");
};

export default function InstructionContent({ item, compact = false }) {
  const type = item.instruction_type;
  const urls = splitUrls(item.instruction, item.instruction_array);

  if (type === "image") {
    return (
      <Image.PreviewGroup>
        <div className={compact ? "grid grid-cols-3 gap-1.5" : "flex flex-wrap gap-2"}>
          {urls.map((u) => (
            <Image
              key={u}
              src={u}
              width={compact ? "100%" : 160}
              height={compact ? 84 : undefined}
              className="rounded-lg object-cover"
              style={{ objectFit: "cover" }}
            />
          ))}
        </div>
      </Image.PreviewGroup>
    );
  }
  if (type === "video") {
    return (
      <div className="flex flex-col gap-2">
        {urls.map((u) => (
          <video key={u} src={u} controls preload="metadata" className="max-h-64 w-full rounded-lg bg-black" />
        ))}
      </div>
    );
  }
  if (type === "voice") {
    return <audio src={urls[0]} controls preload="none" className="w-full" />;
  }
  if (type === "file_attachment") {
    return (
      <div className="flex flex-col gap-2">
        {urls.map((u) => {
          const name = fileNameOf(u);
          const isPpt = /\.pptx?$/i.test(name);
          return (
            <a
              key={u}
              href={u}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-inherit hover:border-brand-300"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-600">
                {isPpt ? <Presentation size={19} /> : <FileText size={19} />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-ink">{isPpt ? "PowerPoint" : "PDF document"}</span>
                <span className="block truncate text-xs text-muted">{name}</span>
              </span>
            </a>
          );
        })}
      </div>
    );
  }
  return (
    <div
      className={`camp-rich ${compact ? "line-clamp-6" : ""}`}
      dangerouslySetInnerHTML={{ __html: toSafeHtml(item.instruction) }}
    />
  );
}
