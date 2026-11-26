import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { App, Button, DatePicker, Input, Result, Skeleton } from "antd";
import dayjs from "dayjs";
import { Download } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { errorText } from "@/lib/http";
import { useCertificateData } from "./api";
import CertificateDocument, { PAGE_H, PAGE_W, downloadCertificatePdf } from "./CertificateDocument";

const LOGO = "/camp_logo.png";

// Fits the fixed-size page into whatever width the screen has.
function useFitScale(ref) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setScale(Math.min(1, el.clientWidth / PAGE_W));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

export default function CertificatePage() {
  const { studentId } = useParams();
  const { message } = App.useApp();
  const { data, isLoading, error } = useCertificateData(studentId);
  const [signatures, setSignatures] = useState({ instructor: "", campManager: "", branchManager: "" });
  const [date, setDate] = useState(dayjs());
  const [busy, setBusy] = useState(false);
  const frameRef = useRef(null);
  const docRef = useRef(null);
  const scale = useFitScale(frameRef);

  const sign = (key) => (e) => setSignatures((s) => ({ ...s, [key]: e.target.value }));

  const onDownload = async () => {
    setBusy(true);
    try {
      await downloadCertificatePdf(docRef.current, `${data?.name || "Student"}_${(date || dayjs()).format("YYYY-MM-DD")}`);
    } catch (err) {
      message.error(errorText(err) || "The PDF couldn't be created.");
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return <Result status="warning" title="Couldn't load this certificate" subTitle={errorText(error)} />;
  }

  return (
    <>
      <PageHeader
        back
        crumbs={[
          { label: "Students", to: "/students" },
          { label: data?.name || "Student", to: `/students/${studentId}` },
          { label: "Certificates", to: `/students/${studentId}/certificates` },
          { label: "Create" },
        ]}
        title="Graduation certificate"
        subtitle={data?.name || " "}
        actions={
          <Button type="primary" icon={<Download size={16} />} loading={busy} disabled={!data} onClick={onDownload}>
            Download PDF
          </Button>
        }
      />

      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Instructor</span>
          <Input value={signatures.instructor} onChange={sign("instructor")} placeholder="Name to print" dir="auto" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Camp manager</span>
          <Input value={signatures.campManager} onChange={sign("campManager")} placeholder="Name to print" dir="auto" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Branch manager</span>
          <Input value={signatures.branchManager} onChange={sign("branchManager")} placeholder="Name to print" dir="auto" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Certification date</span>
          <DatePicker className="w-full" value={date} onChange={setDate} allowClear={false} />
        </label>
      </div>

      <div ref={frameRef} className="card overflow-hidden bg-surface p-0">
        {isLoading ? (
          <div className="p-6">
            <Skeleton active paragraph={{ rows: 8 }} />
          </div>
        ) : (
          <div style={{ height: PAGE_H * scale }}>
            <div data-cert-scale style={{ width: PAGE_W, transform: `scale(${scale})`, transformOrigin: "top left" }}>
              <CertificateDocument
                ref={docRef}
                data={data}
                date={(date || dayjs()).format("ddd MMM D YYYY")}
                signatures={signatures}
                logo={LOGO}
              />
            </div>
          </div>
        )}
      </div>
      {!isLoading && data && !data.levels.length && (
        <p className="mt-3 text-sm text-amber-700">This student has no level scores yet, so the graduation data is empty.</p>
      )}
    </>
  );
}
