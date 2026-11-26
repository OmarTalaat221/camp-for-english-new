import { Construction } from "lucide-react";
import PageHeader from "./PageHeader";

// Holding page for a screen that hasn't moved to the new dashboard yet.
export default function ComingSoon({ label }) {
  return (
    <>
      <PageHeader title={label} />
      <div className="card flex flex-col items-center px-6 py-16 text-center">
        <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-500">
          <Construction size={26} />
        </div>
        <h2 className="mt-4 text-lg font-bold text-teal-900">Moving over in the next phase</h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          {label} still works in the current dashboard. It will appear here with the new design once it has
          been moved over.
        </p>
      </div>
    </>
  );
}
