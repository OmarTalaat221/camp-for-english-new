import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Tooltip } from "antd";
import { ZoomIn, ZoomOut } from "lucide-react";
import AssessmentDocument from "./AssessmentDocument";

const PAGE_WIDTH = 794; // A4 at 96dpi; the PDF is rendered from this exact node.

// The live PDF preview (brief 05.4): the real document, scaled to fit its
// pane. The wrapper takes the page's real scaled height (measured), so a
// report longer than one page is shown in full rather than cut off.
const ReportPreview = forwardRef(function ReportPreview({ schema, values, activeKey, onPickField }, documentRef) {
  const boxRef = useRef(null);
  const pageRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [pageHeight, setPageHeight] = useState(1123);
  const [zoom, setZoom] = useState(1);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return undefined;
    const ro = new ResizeObserver(([entry]) => setPageHeight(entry.contentRect.height));
    ro.observe(page);
    return () => ro.disconnect();
  }, []);

  const fit = boxWidth ? Math.min(1, (boxWidth - 32) / PAGE_WIDTH) : 1;
  const scale = Math.max(0.3, fit * zoom);

  // Bring the field being edited into view inside the preview box.
  useEffect(() => {
    if (!activeKey || !boxRef.current) return;
    const node = boxRef.current.querySelector(`[data-field-key="${activeKey}"]`);
    if (!node) return;
    const box = boxRef.current;
    const top = node.offsetTop * scale - box.clientHeight / 2 + (node.offsetHeight * scale) / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [activeKey, scale]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[14px] border border-line bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-teal-900">Live PDF preview</span>
          <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> Updates as you type
          </span>
        </div>
        <div className="flex items-center">
          <Tooltip title="Zoom out">
            <Button type="text" size="small" icon={<ZoomOut size={16} />} onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))} />
          </Tooltip>
          <Tooltip title="Zoom in">
            <Button type="text" size="small" icon={<ZoomIn size={16} />} onClick={() => setZoom((z) => Math.min(2, z + 0.15))} />
          </Tooltip>
        </div>
      </div>
      <p className="border-b border-line bg-surface px-4 py-1.5 text-center text-[11px] text-muted">
        This is what downloads. Click anything on the page to jump to it. The highlight isn't printed.
      </p>
      <div
        ref={boxRef}
        className="scroll-thin min-h-0 flex-1 overflow-auto bg-slate-200/60 p-4"
        onClick={(e) => {
          const hit = e.target.closest("[data-field-key]");
          if (hit) onPickField?.(hit.getAttribute("data-field-key"));
        }}
      >
        <div
          data-report-scale
          className="mx-auto shadow-lg"
          style={{ width: PAGE_WIDTH * scale, height: pageHeight * scale, overflow: "hidden", background: "#fff" }}
        >
          <div
            data-report-scale
            ref={pageRef}
            style={{ width: PAGE_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            <AssessmentDocument ref={documentRef} schema={schema} values={values} activeKey={activeKey} />
          </div>
        </div>
      </div>
    </div>
  );
});

export default ReportPreview;
