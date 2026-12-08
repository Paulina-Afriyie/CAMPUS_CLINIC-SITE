import { useEffect, useMemo, useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { formatDateLabel, formatTimeLabel } from "../../data/bookingOptions";
import { accraTodayIso, isFutureSlot } from "../../lib/accraTime";
import { entityId, mapAppointment } from "../../lib/appointmentView";
import { listTimeSlots } from "../../services/catalog";
import { rescheduleAppointment, requestRescheduleOtp } from "../../services/appointments";

function slotId(slot) {
  return slot?.id || slot?._id || "";
}

const RescheduleFlow = ({ appointment, onBack, onSuccess }) => {
  const view = mapAppointment(appointment);
  const [step, setStep] = useState(1);
  const [slots, setSlots] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [confirmed, setConfirmed] = useState(null);
  const [otpStep, setOtpStep] = useState("prompt");
  const [otpCode, setOtpCode] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [otpSentPhone, setOtpSentPhone] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setLoadError("");
      try {
        const rows = await listTimeSlots({
          clinicianId: view.clinicianId,
          available: "true",
        });
        const future = (Array.isArray(rows) ? rows : []).filter((slot) => {
          const clinicianMatch =
            !view.clinicianId ||
            entityId(slot.clinicianId) === view.clinicianId;
          return clinicianMatch && isFutureSlot(slot.date, slot.startTime);
        });
        if (!cancelled) setSlots(future);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err.response?.data?.error ||
              "Could not load available times. Try again shortly.",
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [view.clinicianId]);

  const dates = useMemo(() => {
    const today = accraTodayIso();
    const unique = [...new Set(slots.map((slot) => slot.date))]
      .filter((iso) => iso >= today && slots.some((s) => s.date === iso && !s.isBooked && isFutureSlot(s.date, s.startTime)))
      .sort();
    return unique;
  }, [slots]);

  const times = useMemo(
    () =>
      slots
        .filter(
          (slot) =>
            slot.date === selectedDate &&
            !slot.isBooked &&
            isFutureSlot(slot.date, slot.startTime),
        )
        .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime))),
    [slots, selectedDate],
  );

  if (confirmed) {
    const updated = mapAppointment(confirmed.appointment || confirmed);
    return (
      <section className="w-full rounded-3xl border border-[#EED5DF] bg-white p-6 text-center shadow-[0_20px_50px_rgba(140, 0, 59,0.09)] sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#E9B8CC] bg-[#FCEBF2] text-2xl text-[#8C003B]">
          ✓
        </div>
        <h2 className="display-font mt-4 text-2xl font-bold text-[#66012B] sm:text-3xl">
          Appointment Updated
        </h2>
        <p className="mt-2 text-sm text-[#5A464E]">
          Your new consultation time has been successfully confirmed.
        </p>
        <div className="mt-6 bg-gray-100 p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Reference (unchanged)
          </p>
          <p className="mt-1 text-3xl font-bold tracking-wide text-[#66012B]">
            {updated.referenceCode}
          </p>
        </div>
        <div className="mt-5 space-y-3 text-left text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-[#5A464E]">New date & time</span>
            <span className="font-bold text-[#8C003B]">
              {updated.dateLabel}, {updated.timeLabel}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#5A464E]">Clinician</span>
            <span className="font-semibold text-[#66012B]">{updated.clinician}</span>
          </div>
        </div>
        {confirmed.sms?.ok === false ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm leading-6 text-amber-800">
            Your new time is confirmed. We could not send the update text
            {updated.phoneNumber !== "—" ? (
              <>
                {" "}
                to <strong>{updated.phoneNumber}</strong>
              </>
            ) : null}
            . Please save your reference and new time.
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-[#EED5DF] bg-[#FDF2F6] p-4 text-left text-sm leading-6 text-[#5A464E]">
            An updated confirmation text has been sent to{" "}
            <strong className="text-[#66012B]">{updated.phoneNumber}</strong>.
          </div>
        )}
        <button
          type="button"
          onClick={() => onSuccess(confirmed.appointment || confirmed)}
          className="mt-7 w-full cursor-pointer rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#AB0048]"
        >
          View appointment
        </button>
      </section>
    );
  }

  return (
    <section className="w-full rounded-3xl border border-[#EED5DF] bg-white p-6 shadow-[0_20px_50px_rgba(140, 0, 59,0.09)] sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={step === 1 ? onBack : () => setStep((value) => value - 1)}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EED5DF] px-5 py-3 text-sm font-semibold text-[#66012B] transition hover:bg-[#FDF2F6]"
        >
          <FaArrowLeft size={11} />
          Back
        </button>
        <span className="rounded-full bg-[#FCEBF2] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8C003B]">
          Reschedule: Step {step} of 3
        </span>
      </div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-[#5A464E]">
        Ref: {view.referenceCode}
      </p>

      {step === 1 && (
        <>
          <h2 className="display-font mt-2 text-2xl font-bold text-[#66012B]">
            Choose New Date
          </h2>
          <p className="mt-2 text-sm text-[#5A464E]">
            Select a new day for your consultation with {view.clinician}.
          </p>
          <div className="mt-5 flex items-center justify-between rounded-xl border border-[#EED5DF] bg-[#FDF2F6] p-3 text-sm">
            <span className="text-[#5A464E]">Current booking</span>
            <span className="font-semibold text-[#66012B]">
              {view.dateLabel}, {view.timeLabel}
            </span>
          </div>
          {isLoading ? (
            <p className="mt-6 text-sm text-[#5A464E]">Loading available days…</p>
          ) : loadError ? (
            <p className="mt-6 text-sm text-red-500">{loadError}</p>
          ) : dates.length === 0 ? (
            <p className="mt-6 text-sm text-[#5A464E]">
              No future slots are open for this clinician. Ask reception for help.
            </p>
          ) : (
            <div className="mt-6 space-y-2">
              {dates.map((iso) => (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(iso);
                    setSelectedSlot(null);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-4 py-3.5 text-left text-sm transition ${
                    selectedDate === iso
                      ? "border-[#8C003B] bg-[#FCEBF2]/50 font-semibold text-[#66012B]"
                      : "border-[#EED5DF] hover:bg-[#FDF2F6]"
                  }`}
                >
                  {formatDateLabel(iso)}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={!selectedDate}
            onClick={() => setStep(2)}
            className="mt-7 w-full cursor-pointer rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#AB0048] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue to Choose Time
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <h2 className="display-font mt-2 text-2xl font-bold text-[#66012B]">
            Choose New Time
          </h2>
          <p className="mt-2 text-sm text-[#5A464E]">
            Date: {formatDateLabel(selectedDate)}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-2.5">
            {times.map((slot) => {
              const selected = slotId(selectedSlot) === slotId(slot);
              return (
                <button
                  key={slotId(slot)}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={`cursor-pointer rounded-xl border p-3.5 text-center transition ${
                    selected
                      ? "border-[#8C003B] bg-[#8C003B] text-white"
                      : "border-[#EED5DF] hover:bg-[#FDF2F6]"
                  }`}
                >
                  <span className="block text-sm font-semibold">
                    {formatTimeLabel(slot.startTime)}
                  </span>
                  <span className={`mt-0.5 block text-[10px] uppercase tracking-wider ${selected ? "text-white/80" : "text-[#5A464E]"}`}>
                    {selected ? "Selected" : "Available"}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={!selectedSlot}
            onClick={() => setStep(3)}
            className="mt-7 w-full cursor-pointer rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#AB0048] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Review New Time
          </button>
        </>
      )}

      {step === 3 && (
        <>
          <h2 className="display-font mt-2 text-2xl font-bold text-[#66012B]">
            Confirm New Time
          </h2>
          <p className="mt-2 text-sm text-[#5A464E]">
            Review the difference between your previous appointment and the new
            requested time.
          </p>
          <div className="mt-6 divide-y divide-[#e5e7e6] overflow-hidden rounded-2xl border border-[#EED5DF] text-sm">
            <div className="flex justify-between bg-[#FDF2F6] px-4 py-3.5">
              <span className="text-[#5A464E]">Previous time</span>
              <span className="font-medium text-[#8a948f] line-through">
                {view.dateLabel}, {view.timeLabel}
              </span>
            </div>
            <div className="flex justify-between bg-[#FCEBF2]/40 px-4 py-3.5">
              <span className="font-semibold text-[#8C003B]">New time</span>
              <span className="font-bold text-[#8C003B]">
                {formatDateLabel(selectedSlot?.date)},{" "}
                {formatTimeLabel(selectedSlot?.startTime)}
              </span>
            </div>
            <div className="flex justify-between px-4 py-3.5">
              <span className="text-[#5A464E]">Clinician</span>
              <span className="font-semibold text-[#66012B]">{view.clinician}</span>
            </div>
            <div className="flex justify-between bg-[#FDF2F6] px-4 py-3.5">
              <span className="text-[#5A464E]">Reference</span>
              <span className="font-semibold text-[#66012B]">
                {view.referenceCode} (retained)
              </span>
            </div>
          </div>
          {saveError && (
            <p className="mt-4 text-xs text-red-500" role="alert">
              {saveError}
            </p>
          )}
          {otpStep === "prompt" ? (
            <div className="mt-7 flex flex-col gap-3">
              <p className="text-xs text-[#5A464E]">
                For your security, YenCare sends a 4-digit SMS OTP code to your registered phone to verify rescheduling before confirming.
              </p>
              <button
                type="button"
                disabled={isSendingOtp}
                onClick={async () => {
                  setIsSendingOtp(true);
                  setSaveError("");
                  try {
                    const res = await requestRescheduleOtp(view.referenceCode || view.id);
                    setOtpSentPhone(res.maskedPhone || view.phoneNumber);
                    setOtpStep("otp");
                  } catch (err) {
                    setSaveError(
                      err.response?.data?.error ||
                        "Could not send verification code. Please try again or ask reception.",
                    );
                  } finally {
                    setIsSendingOtp(false);
                  }
                }}
                className="w-full cursor-pointer rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#AB0048] disabled:opacity-70"
              >
                {isSendingOtp ? "Sending code…" : "Send verification code via SMS"}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="w-full cursor-pointer rounded-xl border border-[#EED5DF] px-6 py-3.5 text-sm font-semibold text-[#66012B] transition hover:bg-[#FDF2F6]"
              >
                Keep current appointment
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!otpCode || otpCode.trim().length !== 4) {
                  setSaveError("Please enter the 4-digit verification code.");
                  return;
                }
                setIsSaving(true);
                setSaveError("");
                try {
                  const result = await rescheduleAppointment(
                    view.referenceCode || view.id,
                    slotId(selectedSlot),
                    {
                      otpCode: otpCode.trim(),
                      phone:
                        view.phoneNumber && !view.phoneNumber.includes('*')
                          ? view.phoneNumber
                          : undefined,
                    },
                  );
                  setConfirmed(result);
                } catch (err) {
                  setSaveError(
                    err.response?.data?.error ||
                      "Could not reschedule. Check your verification code or that the slot is open.",
                  );
                } finally {
                  setIsSaving(false);
                }
              }}
              className="mt-7 flex flex-col gap-3"
            >
              <div className="rounded-xl border border-[#8C003B]/20 bg-[#FCEBF2] p-3 text-xs text-[#8C003B] text-left">
                Enter the 4-digit SMS code sent to <strong>{otpSentPhone || view.phoneNumber}</strong>.
              </div>
              <div className="text-left">
                <label htmlFor="reschedule-otp-input" className="block text-xs font-bold text-[#66012B]">
                  4-Digit Verification Code
                </label>
                <input
                  id="reschedule-otp-input"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  autoFocus
                  placeholder="e.g. 4829"
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setSaveError("");
                  }}
                  className="mt-1.5 w-full rounded-xl border border-[#EED5DF] bg-white px-4 py-3 text-center font-mono text-xl font-bold tracking-widest text-[#66012B] focus:border-[#8C003B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving || otpCode.length !== 4}
                className="w-full cursor-pointer rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#AB0048] disabled:opacity-70"
              >
                {isSaving ? "Verifying & confirming…" : "Verify & confirm new time"}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    setIsSendingOtp(true);
                    setSaveError("");
                    try {
                      const res = await requestRescheduleOtp(view.referenceCode || view.id);
                      setOtpSentPhone(res.maskedPhone || view.phoneNumber);
                    } catch (err) {
                      setSaveError(
                        err.response?.data?.error ||
                          "Could not resend verification code. Please try again.",
                      );
                    } finally {
                      setIsSendingOtp(false);
                    }
                  }}
                  disabled={isSendingOtp || isSaving}
                  className="font-medium text-[#8C003B] hover:underline cursor-pointer"
                >
                  {isSendingOtp ? "Sending code…" : "Resend code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep("prompt");
                    setOtpCode("");
                    setSaveError("");
                  }}
                  disabled={isSaving}
                  className="text-[#5A464E] hover:text-[#66012B] cursor-pointer"
                >
                  Back to review
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
};

export default RescheduleFlow;
