// Both libraries are loaded on the first export, not with the editor, so
// opening a report stays fast.
//
// Turns the rendered AssessmentDocument node into an A4 PDF.
//
// html2canvas + jsPDF are already dependencies of this dashboard, so this adds
// no new package. The document is laid out at 794x1123px (A4 at 96dpi), which
// means the canvas maps onto the page without any cropping or letterboxing.

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

export const exportAssessmentPdf = async (node, fileName) => {
  if (!node) {
    throw new Error("Nothing to export");
  }

  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const canvas = await html2canvas(node, {
    // 2x keeps the text crisp when the PDF is zoomed or printed; higher scales
    // blow up the file size for no visible gain at A4.
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    // The preview highlights whichever field has focus in the form. That is a
    // screen affordance, not part of the document, so it is stripped from the
    // clone html2canvas rasterises rather than from the live DOM - clearing it
    // on the page would make it flicker every time a report is exported.
    onclone: (clonedDoc) => {
      // The preview shows the page scaled down to fit its pane. The PDF must
      // be the page at its real size, so the scaling is undone in the copy.
      clonedDoc.querySelectorAll("[data-report-scale]").forEach((el) => {
        el.style.transform = "none";
        el.style.width = "auto";
        el.style.height = "auto";
        el.style.overflow = "visible";
      });
      clonedDoc
        .querySelectorAll("[data-preview-highlight]")
        .forEach((el) => {
          el.style.background = "transparent";
          el.style.boxShadow = "none";
        });
    },
  });

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const imgHeightMm = (canvas.height * A4_WIDTH_MM) / canvas.width;

  // A report longer than one page is sliced by moving the same image up by a
  // page each time, which is how jsPDF is normally paged. The SS Profile fits
  // on one page, but a teacher who writes long answers must not lose text.
  let remaining = imgHeightMm;
  let offset = 0;
  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  pdf.addImage(imgData, "JPEG", 0, 0, A4_WIDTH_MM, imgHeightMm);
  remaining -= A4_HEIGHT_MM;

  while (remaining > 0) {
    offset -= A4_HEIGHT_MM;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, offset, A4_WIDTH_MM, imgHeightMm);
    remaining -= A4_HEIGHT_MM;
  }

  pdf.save(`${fileName || "assessment"}.pdf`);
};

export default exportAssessmentPdf;
