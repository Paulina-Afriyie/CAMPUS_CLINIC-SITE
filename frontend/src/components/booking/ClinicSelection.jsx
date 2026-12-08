import { useState } from "react";
import {
  FaArrowLeft,
  FaArrowRight,
  FaCheck,
  FaClock,
} from "react-icons/fa";
import { CLINIC_SITES } from "../../data/bookingOptions";
import { isClinicOpen } from "../../lib/accraTime";

const ClinicSelection = ({
  formData,
  updateFormData,
  onNext,
  onBack,
}) => {
  const [error, setError] = useState("");

  const handleSelect = (clinic) => {
    updateFormData({
      clinicSite: clinic.id,
      clinicianId: "",
      clinician: "",
      clinicianRoom: "",
      roomId: "",
      timeSlotId: "",
      appointmentDate: "",
      appointmentTime: "",
    });

    setError("");
  };

  const handleContinue = () => {
    if (!formData.clinicSite) {
      setError("Please select a clinic");
      return;
    }

    onNext();
  };

  return (
    <section className="w-full rounded-3xl border border-[#EED5DF] bg-white p-6 shadow-[0_20px_50px_rgba(140,0,59,0.09)] sm:p-8">

      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="mb-6 flex cursor-pointer items-center gap-2 rounded-xl border border-[#EED5DF] px-4 py-2.5 text-sm font-semibold text-[#8C003B] transition duration-200 hover:bg-[#FDF2F6]"
      >
        <FaArrowLeft size={11} />
        Back
      </button>

      {/* Header */}
      <div className="text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B7791F]">
          USTED Campus Health Services
        </p>

        <h2 className="mt-2 text-2xl font-bold leading-tight text-[#8C003B] sm:text-3xl">
          Choose Your Clinic
        </h2>

        <span className="mt-2 inline-block rounded-full bg-[#FCEBF2] px-3 py-1 text-xs font-semibold text-[#8C003B]">
          Step 2 of 6
        </span>

        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
          Select the clinic site where you would like to be seen.
        </p>
      </div>

      {/* Clinic Options */}
      <div className="mt-7 space-y-4">
        {CLINIC_SITES.map((clinic) => {
          const isSelected = formData.clinicSite === clinic.id;
          const openNow = isClinicOpen(clinic.id);

          return (
            <button
              key={clinic.id}
              type="button"
              onClick={() => handleSelect(clinic)}
              className={`group relative w-full rounded-2xl border p-5 text-left transition-all duration-200 ${
                isSelected
                  ? "border-[#8C003B] bg-[#FDF2F6] shadow-[0_8px_24px_rgba(140,0,59,0.08)]"
                  : "border-gray-200 bg-white hover:border-[#E9B8CC] hover:bg-[#FFF9FB]"
              }`}
            >
              <div className="flex items-start justify-between gap-4">

                {/* Clinic Information */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-base font-bold sm:text-lg ${
                        isSelected
                          ? "text-[#8C003B]"
                          : "text-[#66012B]"
                      }`}
                    >
                      {clinic.name}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        openNow
                          ? "border border-[#E9B8CC] bg-[#FCEBF2] text-[#8C003B]"
                          : "border border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {openNow ? "Open Now" : "Closed Now"}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-gray-400 sm:text-sm">
                    {clinic.location}
                  </p>
                  {clinic.description ? (
                    <p className="mt-2 text-xs leading-5 text-[#6E5861] sm:text-sm">
                      {clinic.description}
                    </p>
                  ) : null}

                  {/* Opening Hours */}
                  <div className="mt-4 flex items-center gap-2">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isSelected
                          ? "bg-[#F5D6E3] text-[#8C003B]"
                          : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      <FaClock size={12} />
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                        Operating Hours
                      </p>

                      <p className="mt-0.5 text-xs font-semibold text-gray-600 sm:text-sm">
                        {clinic.hoursLabel}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Checkbox */}
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-200 ${
                    isSelected
                      ? "border-[#8C003B] bg-[#8C003B] text-white"
                      : "border-gray-300 bg-white text-transparent group-hover:border-[#8C003B]"
                  }`}
                >
                  <FaCheck size={10} />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <p className="mt-3 text-sm font-medium text-red-500">
          {error}
        </p>
      )}

      {/* Continue */}
      <div className="mt-6">
        <button
          type="button"
          onClick={handleContinue}
          className="relative flex w-full cursor-pointer items-center justify-center rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white transition duration-200 hover:bg-[#AB0048]"
        >
          <span>Continue</span>

          <FaArrowRight
            size={12}
            className="absolute right-6"
          />
        </button>
      </div>
    </section>
  );
};

export default ClinicSelection;
