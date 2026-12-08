import { useCallback, useEffect, useState } from "react";
import { FaSearch, FaUsers } from "react-icons/fa";
import { Link, useSearchParams } from "react-router-dom";
import { isValidGhanaPhone } from "../data/bookingOptions";
import {
  mapAppointment,
  mapQueueStatus,
  normalizeReference,
  QUEUE_STEPS,
  REFERENCE_PATTERN,
} from "../lib/appointmentView";
import { arriveAppointment, getQueueStatus, lookupAppointment } from "../services/appointments";
import { announcePatientCall } from "../lib/clinicSpeech";
import { arrivalState } from "../lib/visitRules";
import { ReferenceBlock } from "../components/ui";

const POLL_MS = 15000;

function ordinal(n) {
  const value = Number(n);
  if (!Number.isFinite(value) || value <= 0) return "at the front";
  const rounded = Math.trunc(value);
  const suffix =
    rounded % 10 === 1 && rounded % 100 !== 11
      ? "st"
      : rounded % 10 === 2 && rounded % 100 !== 12
        ? "nd"
        : rounded % 10 === 3 && rounded % 100 !== 13
          ? "rd"
          : "th";
  return `${rounded}${suffix}`;
}

const Queue = () => {
  const [params, setParams] = useSearchParams();
  const initialRef = normalizeReference(params.get("ref") || "");
  const [referenceValue, setReferenceValue] = useState(initialRef);
  const [phoneValue, setPhoneValue] = useState("");
  const [error, setError] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [appointment, setAppointment] = useState(null);
  const [queue, setQueue] = useState(null);
  const [pollError, setPollError] = useState("");
  const [arriving, setArriving] = useState(false);

  const reference = appointment?.referenceCode || queue?.referenceCode || "";

  const refreshQueue = useCallback(async (ref, { silent } = {}) => {
    if (!ref) return;
    try {
      const status = await getQueueStatus(ref);
      setQueue(status);
      setPollError("");
    } catch (err) {
      if (!silent) {
        setPollError(
          err.response?.data?.error ||
            "Could not refresh queue status. Retrying…",
        );
      } else {
        setPollError("Connection issue. Retrying in 15 seconds…");
      }
    }
  }, []);

  const handleLookup = async (e) => {
    e?.preventDefault();
    setError("");

    const referenceCode = normalizeReference(referenceValue);
    if (!REFERENCE_PATTERN.test(referenceCode)) {
      setError("Enter a valid reference code (e.g. YC-4821).");
      return;
    }
    if (!isValidGhanaPhone(phoneValue)) {
      setError("Enter the Ghana phone number used for this booking (e.g. 024 123 4567).");
      return;
    }
    const query = { reference: referenceCode, phone: phoneValue.trim() };

    setIsLookingUp(true);
    try {
      const found = await lookupAppointment(query);
      setAppointment(found);
      const ref = found.referenceCode;
      setParams({ ref }, { replace: true });
      await refreshQueue(ref);
    } catch (err) {
      setAppointment(null);
      setQueue(null);
      setError(
        err.response?.status === 404 || err.response?.status === 400
          ? "Appointment not found or phone number does not match. Please check both details and try again."
          : err.response?.data?.error || "Unable to connect to the server.",
      );
    } finally {
      setIsLookingUp(false);
    }
  };

  useEffect(() => {
    if (!initialRef || !REFERENCE_PATTERN.test(initialRef)) return undefined;
    let cancelled = false;

    (async () => {
      setIsLookingUp(true);
      try {
        const status = await getQueueStatus(initialRef);
        if (cancelled) return;
        setQueue(status);
      } catch {
        if (!cancelled) {
          setError("We couldn't open that booking. Enter your reference and booking phone number.");
        }
      } finally {
        if (!cancelled) setIsLookingUp(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialRef]);

  useEffect(() => {
    if (!reference) return undefined;
    const id = window.setInterval(() => {
      void refreshQueue(reference, { silent: true });
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [reference, refreshQueue]);

  const view = appointment ? mapAppointment(appointment) : queue ? mapQueueStatus(queue) : null;
  const status = queue?.status || view?.status || "";
  const statusIdx = QUEUE_STEPS.findIndex((step) => step.key === status);
  const token = queue?.queueToken || view?.queueToken;
  const roomLabel = queue?.room?.name || view?.room || "Room";
  const clinicianName = queue?.clinician?.name || view?.clinician;
  const nowServing = queue?.nowServingToken || queue?.roomToken;
  const patientsAhead = queue?.patientsAhead ?? null;
  const waitMins = queue?.estimatedWaitMinutes ?? null;
  const position = queue?.position;

  const liveSummary = view
    ? [
        status === "CALLED"
          ? "It is your turn."
          : status === "WAITING"
            ? `You are ${patientsAhead == null ? "in the queue" : `${patientsAhead} ahead`}.`
            : status === "COMPLETED"
              ? "Your visit is finished."
              : status === "CHECKED_IN"
              ? "You have arrived. Reception will add you to the queue."
              : status === "CANCELLED"
                ? "This appointment was cancelled."
                : `Status: ${status || "unknown"}.`,
        token ? `Token ${token}.` : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "";

  return (
    <main className="mx-auto flex min-h-[calc(100vh-80px)] w-full max-w-3xl flex-col px-5 pb-16 pt-28 sm:px-8">
      {!view ? (
        <section className="rounded-3xl border border-[#EED5DF] bg-white p-6 shadow-[0_20px_50px_rgba(140, 0, 59,0.09)] sm:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCEBF2] text-xl text-[#8C003B]">
            <FaUsers />
          </span>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-[#B7791F]">
            Live queue
          </p>
          <h1 className="display-font mt-3 text-3xl font-bold text-[#66012B] sm:text-4xl">
            Know your place in line.
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#5A464E]">
            Enter your YC reference and the phone number on your booking to see
            your token, wait time, and who is being served.
          </p>

          <form onSubmit={handleLookup} className="mt-6 space-y-4">
            <div>
              <label htmlFor="queue-reference" className="text-sm font-bold text-[#66012B]">
                Appointment Reference Code
              </label>
              <input
                id="queue-reference"
                value={referenceValue}
                onChange={(e) => setReferenceValue(e.target.value.toUpperCase())}
                autoComplete="off"
                className="mt-2 w-full rounded-xl border border-[#cbdcd3] bg-[#fbfdfc] px-4 py-3 text-sm text-[#66012B] outline-none focus:border-[#8C003B] focus:ring-4 focus:ring-[#8C003B]/10"
                placeholder="e.g. YC-4821"
              />
            </div>
            <div>
              <label htmlFor="queue-phone" className="text-sm font-bold text-[#66012B]">
                Booking Phone Number
              </label>
              <input
                id="queue-phone"
                type="tel"
                value={phoneValue}
                onChange={(e) => setPhoneValue(e.target.value)}
                autoComplete="tel-national"
                className="mt-2 w-full rounded-xl border border-[#cbdcd3] bg-[#fbfdfc] px-4 py-3 text-sm text-[#66012B] outline-none focus:border-[#8C003B] focus:ring-4 focus:ring-[#8C003B]/10"
                placeholder="e.g. 024 123 4567"
              />
            </div>
            {error && (
              <p className="mt-2 text-xs text-red-500" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={isLookingUp}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#8C003B] px-6 py-4 text-sm font-semibold text-white transition hover:bg-[#AB0048] disabled:opacity-70"
            >
              <FaSearch size={13} />
              {isLookingUp ? "Looking up…" : "Check queue"}
            </button>
          </form>
        </section>
      ) : (
        <section className="rounded-3xl border border-[#EED5DF] bg-white p-6 shadow-[0_20px_50px_rgba(140, 0, 59,0.09)] sm:p-8">
          <div className="flex items-center justify-between border-b border-[#e5e7e6] pb-4">
            <button
              type="button"
              onClick={() => {
                setAppointment(null);
                setQueue(null);
                setPhoneValue("");
                setParams({});
              }}
              className="text-sm font-semibold text-[#5A464E] hover:text-[#66012B]"
            >
              New search
            </button>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A464E]">
              Live Queue · 15s refresh
            </span>
          </div>

          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {liveSummary}
          </p>

          <div className="mt-6 flex items-center justify-between">
            {QUEUE_STEPS.map((step, index) => {
              const isActive = index === statusIdx;
              const isPast = statusIdx > index;
              return (
                <div key={step.key} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center">
                    <div
                      className={`flex h-11 w-11 items-center justify-center text-[10px] font-bold ${
                        isPast
                          ? "bg-[#8C003B] text-white"
                          : isActive
                            ? "bg-[#66012B] text-white"
                            : "border border-[#EED5DF] bg-[#f0f2f1] text-[#8a948f]"
                      }`}
                    >
                      {index + 1}
                    </div>
                    <span
                      className={`mt-1 text-center text-[9px] font-bold uppercase tracking-wider ${
                        isActive ? "text-[#66012B]" : "text-[#8a948f]"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {index < QUEUE_STEPS.length - 1 && (
                    <div
                      className={`mb-4 h-0.5 flex-1 ${isPast ? "bg-[#8C003B]" : "bg-[#e5e7e6]"}`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {pollError && (
            <p className="mt-4 rounded-xl border border-[#fcd34d] bg-[#fef7ed] px-3 py-2 text-xs text-[#92400e]">
              {pollError}
            </p>
          )}

          <p className="mt-6 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-[#B7791F]">
            {view.clinic}
          </p>

          {status === "CALLED" ? (
            <div className="mt-3 animate-pulse rounded-2xl border-2 border-[#8C003B] bg-[#FCEBF2] p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8C003B]">
                It&apos;s your turn
              </p>
              <p className="mt-2 font-mono text-5xl font-bold text-[#66012B]">
                {token || view.referenceCode}
              </p>
              {view.fullName ? (
                <h2 className="mt-3 text-lg font-bold text-[#66012B]">{view.fullName}</h2>
              ) : null}
              <p className="mt-1 text-sm font-semibold text-[#8C003B]">
                Please proceed to {roomLabel}
              </p>
              <p className="mt-1 text-xs text-[#5A464E]">
                {clinicianName} is ready for you.
              </p>
              <button
                type="button"
                onClick={() =>
                  announcePatientCall(view.fullName || "Patient", roomLabel, token)
                }
                className="mt-4 rounded-xl border border-[#8C003B] bg-white px-4 py-2 text-xs font-semibold text-[#8C003B] hover:bg-[#FCEBF2]"
              >
                Replay call
              </button>
            </div>
          ) : status === "WAITING" ? (
            <div className="mt-3 rounded-2xl border border-[#fcd34d] bg-[#fef7ed] p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-[#b7791f]">
                Your queue token
              </p>
              <p className="mt-2 font-mono text-5xl font-bold text-[#66012B]">
                {token || "Pending"}
              </p>
              {view.fullName ? (
                <h2 className="mt-3 text-lg font-bold text-[#66012B]">{view.fullName}</h2>
              ) : null}
              <div className="mt-4 flex items-center justify-center gap-6 border-t border-[#fcd34d]/40 pt-4">
                <div>
                  <p className="font-mono text-2xl font-bold text-[#b7791f]">
                    {patientsAhead ?? "—"}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A464E]">
                    Ahead
                  </p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-bold text-[#b7791f]">
                    ~{waitMins ?? 15}m
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A464E]">
                    Est. wait
                  </p>
                </div>
              </div>
              <p className="mt-4 text-sm font-semibold text-[#78350f]">
                {position
                  ? `You are ${ordinal(position)} in line`
                  : "You are in the live queue"}
                {nowServing ? ` · Now serving ${nowServing}` : ""}
              </p>
              {patientsAhead >= 2 ? (
                <p className="mt-3 text-left text-xs leading-5 text-[#AB0048]">
                  You can wait nearby. Come back when 1 person remains. We will also text you.
                </p>
              ) : patientsAhead === 1 ? (
                <p className="mt-3 text-left text-xs leading-5 text-[#78350f]">
                  You&apos;re next. Please return to the clinic waiting area.
                </p>
              ) : (
                <p className="mt-3 text-left text-xs leading-5 text-[#78350f]">
                  You&apos;re at the front of the queue. Stay at the clinic — you will be called next.
                </p>
              )}
            </div>
          ) : status === "CHECKED_IN" ? (
            <div className="mt-3 rounded-2xl border border-[#E9B8CC] bg-[#FCEBF2] p-6 text-center">
              <p className="inline-flex items-center gap-1.5 border border-[#E9B8CC] bg-white px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#8C003B]">
                <span className="h-2 w-2 rounded-full bg-[#8C003B]" />
                Arrived · awaiting reception
              </p>
              <h2 className="mt-3 text-lg font-bold text-[#66012B]">
                Reception will add you to the queue
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-[#5A464E]">
                You&apos;ve told YɛnCare you&apos;re here. Present this reference at the desk.
                Staff check-in assigns your live queue token.
              </p>
              <div className="mt-4">
                <ReferenceBlock
                  code={view.referenceCode}
                  subtext="Show this code to the receptionist."
                />
              </div>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  to={`/clinic-activity?ref=${encodeURIComponent(view.referenceCode)}`}
                  className="flex flex-1 items-center justify-center rounded-xl border border-[#EED5DF] bg-white px-4 py-3 text-sm font-semibold text-[#66012B] hover:bg-[#FDF2F6]"
                >
                  Clinic activity
                </Link>
                <Link
                  to={`/appointments?ref=${encodeURIComponent(view.referenceCode)}`}
                  className="flex flex-1 items-center justify-center rounded-xl bg-[#8C003B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#AB0048]"
                >
                  Appointment details
                </Link>
              </div>
            </div>
          ) : status === "COMPLETED" ? (
            <div className="mt-3 rounded-2xl border border-[#E9B8CC] bg-[#FCEBF2] p-6 text-center">
              <h2 className="text-lg font-bold text-[#66012B]">Visit completed</h2>
              <p className="mt-1 text-sm text-[#5A464E]">Your consultation is complete. Take care.</p>
            </div>
          ) : (
            <div className="mt-3 rounded-2xl border border-[#EED5DF] bg-[#f0f2f1] p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Booked · not arrived
              </p>
              <h2 className="mt-2 text-lg font-bold text-[#66012B]">
                Queue position pending check-in
              </h2>
              <p className="mt-2 text-sm text-[#5A464E]">
                Personal queue numbers are assigned when reception checks you in.
                You do not have a queue number yet.
              </p>
              {status === "BOOKED" && (() => {
                const arrivalStatus = arrivalState(view);
                if (!arrivalStatus.canArrive) {
                  return (
                    <div className="mt-4 rounded-xl border border-[#EED5DF] bg-[#f7f8f7] p-3 text-xs text-[#5A464E]">
                      {arrivalStatus.reason}
                    </div>
                  );
                }
                return (
                  <button
                    type="button"
                    disabled={arriving}
                    onClick={async () => {
                      setArriving(true);
                      try {
                        await arriveAppointment(view.referenceCode);
                        await refreshQueue(view.referenceCode);
                      } catch (err) {
                        setPollError(
                          err.response?.data?.error ||
                            "Could not record arrival. Please tell reception.",
                        );
                      } finally {
                        setArriving(false);
                      }
                    }}
                    className="mt-4 rounded-xl bg-[#8C003B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#AB0048] disabled:opacity-60"
                  >
                    {arriving ? "Recording…" : "I've arrived"}
                  </button>
                );
              })()}
              {nowServing && (
                <p className="mt-3 text-sm font-semibold text-[#66012B]">
                  Clinic is now serving {nowServing}
                </p>
              )}
            </div>
          )}

          <div className="mt-5 divide-y divide-[#e5e7e6] overflow-hidden rounded-2xl border border-[#EED5DF] text-sm">
            <div className="flex justify-between bg-[#f7f8f7] px-4 py-3">
              <span className="text-[#5A464E]">Clinician</span>
              <span className="font-semibold text-[#66012B]">{clinicianName}</span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-[#5A464E]">Room</span>
              <span className="font-semibold text-[#66012B]">{roomLabel}</span>
            </div>
            <div className="flex justify-between bg-[#f7f8f7] px-4 py-3">
              <span className="text-[#5A464E]">Scheduled time</span>
              <span className="font-semibold text-[#66012B]">{view.timeLabel}</span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-[#5A464E]">Reference</span>
              <span className="font-semibold text-[#66012B]">{view.referenceCode}</span>
            </div>
          </div>
        </section>
      )}
    </main>
  );
};

export default Queue;
