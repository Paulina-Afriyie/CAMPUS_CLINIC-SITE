import { useEffect, useState } from "react";
import { ROSTER_FILTERS, sortRoster } from "./staffUtils";
import { staffActionState } from "../../lib/visitRules";
import { StatusBadge } from "../ui";

export default function StaffRoster({
  appointments,
  filteredAppointments,
  statusFilter,
  onFilterChange,
  highlightedId,
  updatingId,
  loading,
  error,
  onRetry,
  onCheckIn,
  onCheckInToQueue,
  onOpenVerification,
  onNoShow,
  onOpenWalkIn,
  onOpenRecord,
}) {
  const [, setNow] = useState(() => new Date());
  const sorted = sortRoster(filteredAppointments);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[#EED5DF] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
            Clinical Roster
          </p>
          <h2 className="text-2xl font-bold text-[#66012B]">Appointments Roster</h2>
          <p className="mt-1 text-sm text-[#66706B]">
            Visits scheduled for this date — not the day the booking was created.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWalkIn}
          className="rounded-xl bg-[#8C003B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#AB0048]"
        >
          + Add Walk-In
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {ROSTER_FILTERS.map((filter) => {
          const active = statusFilter === filter.id;
          const count =
            filter.id === "all"
              ? appointments.length
              : filter.id === "WALK_IN"
                ? appointments.filter((appt) => appt.bookingType === "WALK_IN").length
                : appointments.filter((appt) => appt.status === filter.id).length;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => onFilterChange(filter.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                active
                  ? "bg-[#8C003B] text-white"
                  : "border border-[#EED5DF] bg-white text-[#66012B] hover:bg-[#FCEBF2]"
              }`}
            >
              {filter.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading roster…</p>
      ) : error ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 border border-warning-border bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          <p>{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-11 border border-clinic-border bg-surface px-3 py-2 text-xs font-semibold text-primary hover:bg-surface-secondary"
            >
              Retry
            </button>
          )}
        </div>
      ) : sorted.length === 0 ? (
        <p className="text-sm text-gray-500">
          {appointments.length === 0
            ? "No appointments for this clinic on this date."
            : "No appointments match this filter or search."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((appt) => (
            (() => {
              const actionState = staffActionState(appt);
              return (
            <div
              key={appt.id}
              id={`staff-appt-${appt.id}`}
              className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-[0_14px_30px_rgba(140, 0, 59,0.07)] ${
                highlightedId === appt.id
                  ? "border-[#8C003B] ring-2 ring-[#8C003B]/25"
                  : "border-[#EED5DF]"
              }`}
              onClick={() => onOpenRecord?.(appt.id)}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-[#B7791F]">
                  {appt.reference}
                </span>
                <StatusBadge
                  status={appt.status}
                  token={appt.queueToken}
                  size="sm"
                />
              </div>
              <h3 className="mt-3 text-lg font-bold text-[#66012B]">{appt.patientName}</h3>
              <p className="mt-1 text-sm text-gray-500">
                {appt.service} · {appt.date ? `${appt.date} · ` : ""}{appt.time}
              </p>
              {(appt.studentIndex || appt.phone) && (
                <p className="mt-1 text-xs text-gray-400">
                  {[
                    appt.studentIndex ? `Index ${appt.studentIndex}` : null,
                    appt.phone || null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {appt.bookingType === "WALK_IN" && (
                  <StatusBadge status="WALK_IN" size="sm" />
                )}
                {appt.verificationStatus === "VERIFIED" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                    <span>✓</span> ID Verified
                  </span>
                )}
                {appt.verificationStatus === "FAILED" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                    <span>⚠️</span> ID Failed
                  </span>
                )}
                {appt.verificationStatus === "PENDING" &&
                  !(appt.clinicSite === "knust-hospital" && !appt.studentIndex) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                      <span>●</span> ID Pending
                    </span>
                  )}
              </div>

              {appt.status === "BOOKED" && (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onCheckIn(appt.id);
                      }}
                      disabled={updatingId === appt.id || !actionState.canCheckIn}
                      aria-describedby={actionState.checkInNote ? `${appt.id}-checkin-reason` : undefined}
                      className="w-full rounded-xl bg-[#8C003B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#AB0048] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
                    >
                      {updatingId === appt.id ? "Updating…" : "Check In"}
                    </button>
                    {actionState.checkInNote && (
                      <p id={`${appt.id}-checkin-reason`} className="mt-1.5 text-[11px] leading-4 text-gray-600">
                        {actionState.checkInNote}
                      </p>
                    )}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onNoShow(appt.id);
                      }}
                      disabled={updatingId === appt.id || !actionState.canNoShow}
                      aria-describedby={actionState.noShowNote ? `${appt.id}-noshow-reason` : undefined}
                      className="w-full rounded-xl border border-[#f1c0c0] bg-[#FFF5F5] px-3 py-2 text-sm font-semibold text-[#9B2C2C] hover:bg-[#fde8e8] disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-500"
                    >
                      No-Show
                    </button>
                    {actionState.noShowNote && (
                      <p id={`${appt.id}-noshow-reason`} className="mt-1.5 text-[11px] leading-4 text-gray-600">
                        {actionState.noShowNote}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {appt.status === "CHECKED_IN" && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (
                        appt.verificationStatus !== "VERIFIED" &&
                        appt.verificationStatus !== "EXEMPT" &&
                        !(appt.clinicSite === "knust-hospital" && !appt.studentIndex) &&
                        onOpenVerification
                      ) {
                        onOpenVerification(appt);
                      } else {
                        onCheckInToQueue(appt.id);
                      }
                    }}
                    disabled={updatingId === appt.id || !actionState.canQueue}
                    aria-describedby={actionState.queueNote ? `${appt.id}-queue-reason` : undefined}
                    className="w-full rounded-xl bg-[#8C003B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AB0048] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
                  >
                    {updatingId === appt.id ? "Updating…" : "Check In to Queue"}
                  </button>
                  {actionState.queueNote && (
                    <p id={`${appt.id}-queue-reason`} className="mt-1.5 text-[11px] leading-4 text-gray-600">
                      {actionState.queueNote}
                    </p>
                  )}
                </div>
              )}
            </div>
              );
            })()
          ))}
        </div>
      )}
    </div>
  );
}
