import { Fragment } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";

// Title block at the top of every screen: breadcrumb trail, title, one-line
// subtitle and the screen's main actions on the right.
export default function PageHeader({ title, subtitle, crumbs = [], actions, back, sticky = false }) {
  const navigate = useNavigate();

  return (
    <div
      className={
        sticky
          ? "sticky top-16 z-10 -mx-4 mb-6 border-b border-line bg-surface/95 px-4 pb-4 pt-1 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
          : "mb-6"
      }
    >
      {crumbs.length > 0 && (
        <nav className="mb-1.5 flex flex-wrap items-center gap-1 text-xs text-muted" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <Fragment key={`${c.label}-${i}`}>
              {i > 0 && <ChevronRight size={12} className="text-slate-300" />}
              {c.to ? (
                <Link to={c.to} className="text-muted hover:text-teal-900">
                  {c.label}
                </Link>
              ) : (
                <span className="text-slate-500">{c.label}</span>
              )}
            </Fragment>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {back && (
          <button
            type="button"
            onClick={() => (typeof back === "string" ? navigate(back) : navigate(-1))}
            className="grid size-9 place-items-center rounded-lg border border-line bg-white text-slate-600 hover:text-teal-900"
            aria-label="Back"
          >
            <ArrowLeft size={17} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] font-bold leading-tight text-teal-900">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
