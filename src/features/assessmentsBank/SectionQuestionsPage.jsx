import { useParams } from "react-router-dom";
import QuestionBank from "./QuestionBank";
import { levelCrumbs, useLevelContext } from "./useLevelContext";

// Old /levels/:levelId/sections/:section_id/Examquestions: a section's exam.
export default function SectionQuestionsPage() {
  const { levelId, sectionId } = useParams();
  const { levelName, sectionName } = useLevelContext(levelId, sectionId);
  return (
    <QuestionBank
      bank="section"
      scopeId={sectionId}
      initialAnswers={3}
      title={`${sectionName} exam questions`}
      crumbs={levelCrumbs(levelId, levelName, { label: sectionName }, { label: "Exam questions" })}
      back={`/levels/${levelId}/sections`}
    />
  );
}
