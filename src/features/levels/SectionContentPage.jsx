import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Tabs } from "antd";
import { ListChecks } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import NotFound from "@/components/NotFound";
import { isPresentation, levelPaths, useLevel, usePdfs, useSection, useVideos, useVoices } from "./api";
import VideosTab from "./content/VideosTab";
import FilesTab from "./content/FilesTab";
import VoicesTab from "./content/VoicesTab";

// One page for a section's content. Each tab keeps the old screen's URL:
// /levels/:levelId/sections/:sectionId/{videos,pdfs,voices,powerpoint}
const TABS = ["videos", "pdfs", "voices", "powerpoint"];

const Count = ({ label, n }) => (
  <span className="inline-flex items-center gap-1.5">
    {label}
    {n > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{n}</span>}
  </span>
);

export default function SectionContentPage() {
  const { levelId, sectionId, tab } = useParams();
  const navigate = useNavigate();
  const known = TABS.includes(tab);

  const { level } = useLevel(levelId);
  const { section } = useSection(levelId, sectionId);
  // All three lists load up front so every tab shows its count.
  const videos = useVideos(known ? sectionId : null);
  const pdfs = usePdfs(known ? sectionId : null);
  const voices = useVoices(known ? sectionId : null);

  const allFiles = pdfs.data || [];
  const docs = allFiles.filter((f) => !isPresentation(f.pdf_link));
  const slides = allFiles.filter((f) => isPresentation(f.pdf_link));

  if (!known) return <NotFound />;

  const levelName = level?.level_name || `Level #${levelId}`;
  const sectionName = section?.section_name || `Section #${sectionId}`;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Levels", to: levelPaths.list },
          { label: levelName, to: levelPaths.sections(levelId) },
          { label: sectionName },
        ]}
        title={sectionName}
        subtitle={`Content for ${levelName}`}
        back={levelPaths.sections(levelId)}
        actions={
          <Link to={levelPaths.sectionQuestions(levelId, sectionId)}>
            <Button icon={<ListChecks size={16} />}>Exam questions</Button>
          </Link>
        }
      />

      <Tabs
        activeKey={tab}
        onChange={(t) => navigate(levelPaths.section(levelId, sectionId, t), { replace: true })}
        destroyInactiveTabPane
        items={[
          {
            key: "videos",
            label: <Count label="Videos" n={videos.data?.length || 0} />,
            children: <VideosTab sectionId={sectionId} query={videos} />,
          },
          {
            key: "pdfs",
            label: <Count label="PDFs" n={docs.length} />,
            children: <FilesTab sectionId={sectionId} kind="pdf" files={docs} query={pdfs} />,
          },
          {
            key: "voices",
            label: <Count label="Voices" n={voices.data?.length || 0} />,
            children: <VoicesTab sectionId={sectionId} query={voices} />,
          },
          {
            key: "powerpoint",
            label: <Count label="PowerPoint" n={slides.length} />,
            children: <FilesTab sectionId={sectionId} kind="powerpoint" files={slides} query={pdfs} />,
          },
        ]}
      />
    </>
  );
}
