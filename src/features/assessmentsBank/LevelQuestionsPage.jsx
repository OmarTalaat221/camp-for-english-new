import { useParams } from "react-router-dom";
import QuestionBank from "./QuestionBank";
import { levelCrumbs, useLevelContext } from "./useLevelContext";

// Old /levels/:level_id/questions: the level's final exam.
export default function LevelQuestionsPage() {
  const { levelId } = useParams();
  const { levelName } = useLevelContext(levelId);
  return (
    <QuestionBank
      bank="level"
      scopeId={levelId}
      initialAnswers={4}
      title={`${levelName} exam questions`}
      crumbs={levelCrumbs(levelId, levelName, { label: "Exam questions" })}
      back={`/levels/${levelId}/sections`}
    />
  );
}
