import QuestionBank from "./QuestionBank";

// Old /levels/exams: the placement test new students take.
export default function PlacementTestPage() {
  return (
    <QuestionBank
      bank="placement"
      initialAnswers={2}
      title="Placement test"
      crumbs={[{ label: "Levels", to: "/levels" }, { label: "Placement test" }]}
      exportName="Placement_test_questions"
    />
  );
}
