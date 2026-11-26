import { forwardRef } from "react";

// The printable graduation certificate, A4 landscape at 96dpi (1122 x 794 px)
// so the canvas maps 1:1 onto the PDF page.
//
// Styled inline with fixed colours on purpose, like the report document in
// features/assessments: html2canvas rasterises this node, and the app's
// Tailwind palette (oklch colours, CSS variables) does not survive it. The
// values are the brand tokens from styles/index.css.
export const PAGE_W = 1122;
export const PAGE_H = 794;

const TEAL = "#0E4D49";
const TEAL_BADGE = "#0b4f4c";
const ORANGE = "#EB5E28";
const INK = "#333333";
const MUTED = "#555555";
const WHITE = "#ffffff";

const FONT = "'Segoe UI', Tahoma, Geneva, Verdana, Arial, sans-serif";
const LEFT_W = Math.round(PAGE_W * 0.42);
const CUT = 60;

const badge = {
  background: TEAL_BADGE,
  color: WHITE,
  padding: "6px 12px",
  borderRadius: 4,
  fontWeight: 700,
  fontSize: 14,
  display: "inline-block",
};

function Signature({ title, name }) {
  return (
    <div style={{ width: "28%", textAlign: "center" }}>
      <div style={{ fontSize: 18, fontWeight: 700, color: INK, marginBottom: 10 }}>{title}</div>
      <div
        style={{
          borderBottom: `2px solid ${ORANGE}`,
          minHeight: 34,
          padding: 5,
          fontSize: 18,
          fontWeight: 700,
          color: TEAL,
        }}
      >
        {name}
      </div>
    </div>
  );
}

const CertificateDocument = forwardRef(function CertificateDocument({ data, date, signatures, logo }, ref) {
  const levels = data?.levels || [];
  const first = levels[0];
  const last = levels[levels.length - 1];

  return (
    <div
      ref={ref}
      style={{
        width: PAGE_W,
        height: PAGE_H,
        background: WHITE,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        fontFamily: FONT,
        color: INK,
        boxSizing: "border-box",
      }}
    >
      {/* Left: photo, name, current level, date */}
      <div style={{ width: LEFT_W, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ position: "relative", width: "100%", height: "55%", overflow: "hidden", background: WHITE }}>
          <img
            src={data?.image || logo}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: data?.image ? "cover" : "contain" }}
          />
          {/* The angled cut under the photo, drawn with two border triangles
              because html2canvas ignores clip-path. */}
          <div
            style={{
              position: "absolute",
              left: 0,
              bottom: -1,
              width: 0,
              height: 0,
              borderBottom: `${CUT}px solid ${WHITE}`,
              borderRight: `${LEFT_W / 2}px solid transparent`,
            }}
          />
          <div
            style={{
              position: "absolute",
              right: 0,
              bottom: -1,
              width: 0,
              height: 0,
              borderBottom: `${CUT}px solid ${WHITE}`,
              borderLeft: `${LEFT_W / 2}px solid transparent`,
            }}
          />
        </div>

        <div style={{ width: "100%", textAlign: "center", padding: 20, marginTop: -20 }}>
          <div dir="auto" style={{ fontSize: 36, fontWeight: 700, marginBottom: 15, lineHeight: 1.2 }}>
            {data?.name}
          </div>
          {last && (
            <div style={{ fontSize: 22 }}>
              <span style={{ color: TEAL, fontWeight: 700 }}>Current Evaluation: </span>
              {last.level_name}
            </div>
          )}
        </div>

        <div style={{ padding: "0 30px 50px", fontSize: 14, color: MUTED }}>
          <strong>Certification date:</strong> {date}
        </div>
      </div>

      {/* Right: graduation data and signatures */}
      <div style={{ flex: 1, height: "100%", padding: "30px 40px 40px", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
          <div>
            <div dir="auto" style={{ fontSize: 32, lineHeight: 1.2 }}>
              {data?.name}
            </div>
            {data?.phone && <div style={{ fontSize: 16, color: MUTED, marginTop: 5 }}>{data.phone}</div>}
          </div>
          <img src={logo} alt="" style={{ width: 120, objectFit: "contain" }} />
        </div>

        <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 36 }}>Graduation Data</div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 30 }}>
          <div style={{ width: "55%" }}>
            {levels.map((l, i) => (
              <div key={`${l.level_id}-${i}`} style={{ marginBottom: 18 }}>
                <span style={badge}>{l.level_name} :</span>
                <div style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 700 }}>
                  {l.level_description ? `(${l.level_description}) ` : ""}with grade of {l.score ?? "-"}/{l.total_score ?? "-"}
                </div>
              </div>
            ))}
          </div>
          <div style={{ width: "40%", display: "flex", flexDirection: "column", gap: 20 }}>
            {[
              ["Branch", data?.branch || "-"],
              ["Starting Evaluation", first?.level_name || "-"],
              ["Levels count", levels.length],
            ].map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={badge}>{label}</span>
                <b style={{ fontSize: 16 }}>{value}</b>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginTop: "auto",
            marginBottom: 10,
            paddingRight: 50,
          }}
        >
          <Signature title="Instructor" name={signatures?.instructor} />
          <Signature title="Camp Manager" name={signatures?.campManager} />
          <Signature title="Branch Manager" name={signatures?.branchManager} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <img src={logo} alt="" style={{ width: 60, objectFit: "contain" }} />
        </div>
      </div>

      <div style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: 25, background: TEAL_BADGE }} />
    </div>
  );
});

export default CertificateDocument;

// A4 landscape PDF of the rendered certificate. Both libraries load only on
// the first download.
export async function downloadCertificatePdf(node, fileName) {
  if (!node) throw new Error("Nothing to export");
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const canvas = await html2canvas(node, {
    scale: 2,
    useCORS: true,
    backgroundColor: WHITE,
    // The preview is scaled down to fit the screen; the file is full size.
    onclone: (doc) => {
      doc.querySelectorAll("[data-cert-scale]").forEach((el) => {
        el.style.transform = "none";
      });
    },
  });
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
  pdf.save(`${fileName || "certificate"}.pdf`);
}
