import { useCallback, useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import {
  Bold,
  Heading3,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";

// Text written before the rich editor existed is plain text with newlines.
// Blank lines become paragraphs and single newlines line breaks, so it opens
// looking the way it was written. HTML passes through untouched.
export const toEditorHtml = (value) => {
  if (!value) return "";
  if (/<\/?[a-z][\s\S]*>/i.test(value)) return value;
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return value
    .split(/\n{2,}/)
    .map((block) => `<p>${esc(block).split("\n").join("<br />")}</p>`)
    .join("");
};

// An empty TipTap document is "<p></p>", which would pass a required check.
export const isRichTextEmpty = (html) =>
  !html || html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === "";

function Tool({ onClick, active, disabled, title, icon: Icon }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid size-8 place-items-center rounded-md transition",
        active ? "bg-brand-50 text-brand-600" : "text-slate-600 hover:bg-slate-100",
        disabled && "opacity-40"
      )}
    >
      <Icon size={16} />
    </button>
  );
}

export default function RichTextEditor({ value, onChange, disabled = false, placeholder = "Write the instruction…" }) {
  const editor = useEditor({
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        // Every heading level stays allowed: older instructions may hold
        // H1/H2 from pasted text, and restricting levels would drop them on
        // the next edit. The toolbar itself only offers H3.
        // Clicking a link in the editor places the cursor; the student app opens it.
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes: { class: "camp-rte-content min-h-[180px] px-4 py-3 outline-none" },
    },
    onUpdate: ({ editor: e }) => {
      const html = e.getHTML();
      onChange(isRichTextEmpty(html) ? "" : html);
    },
  });

  // Follow the parent when it swaps the content (opening another
  // instruction), without fighting what's being typed.
  useEffect(() => {
    if (!editor) return;
    const incoming = toEditorHtml(value);
    if (incoming !== editor.getHTML() && !editor.isFocused) {
      editor.commands.setContent(incoming, { emitUpdate: false });
    }
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  const setLink = useCallback(() => {
    if (!editor) return;
    const previous = editor.getAttributes("link").href || "";
    const url = window.prompt("Link address", previous);
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }, [editor]);

  if (!editor) return null;
  const chain = () => editor.chain().focus();

  return (
    <div className={cn("overflow-hidden rounded-xl border border-line bg-white focus-within:border-brand-300", disabled && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-surface px-2 py-1.5">
        <Tool title="Bold" icon={Bold} active={editor.isActive("bold")} onClick={() => chain().toggleBold().run()} />
        <Tool title="Italic" icon={Italic} active={editor.isActive("italic")} onClick={() => chain().toggleItalic().run()} />
        <Tool title="Underline" icon={Underline} active={editor.isActive("underline")} onClick={() => chain().toggleUnderline().run()} />
        <span className="mx-1 h-5 w-px bg-line" />
        <Tool title="Heading" icon={Heading3} active={editor.isActive("heading", { level: 3 })} onClick={() => chain().toggleHeading({ level: 3 }).run()} />
        <Tool title="Bulleted list" icon={List} active={editor.isActive("bulletList")} onClick={() => chain().toggleBulletList().run()} />
        <Tool title="Numbered list" icon={ListOrdered} active={editor.isActive("orderedList")} onClick={() => chain().toggleOrderedList().run()} />
        <Tool title="Quote" icon={Quote} active={editor.isActive("blockquote")} onClick={() => chain().toggleBlockquote().run()} />
        <span className="mx-1 h-5 w-px bg-line" />
        <Tool title="Add link" icon={Link2} active={editor.isActive("link")} onClick={setLink} />
        <Tool title="Remove link" icon={Link2Off} disabled={!editor.isActive("link")} onClick={() => chain().unsetLink().run()} />
        <span className="flex-1" />
        <Tool title="Undo" icon={Undo2} disabled={!editor.can().undo()} onClick={() => chain().undo().run()} />
        <Tool title="Redo" icon={Redo2} disabled={!editor.can().redo()} onClick={() => chain().redo().run()} />
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
