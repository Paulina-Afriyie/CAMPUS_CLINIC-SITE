import { useState } from "react";
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import { registerPatient } from "../../services/patients";
import { useApiRequest } from "../../hooks/useApiRequest";
import {
  isValidFullName,
  isValidGhanaPhone,
  isValidStudentIndex,
} from "../../data/bookingOptions";
import { Button, GhanaPhoneInput } from "../ui";

const PersonalDetails = ({ formData, updateFormData, onNext, onBack }) => {
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const { run, status } = useApiRequest(registerPatient);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let nextValue = value;

    if (name === "studentIndex") {
      nextValue = value.replace(/\D/g, "").slice(0, 10);
    }

    updateFormData({
      [name]: nextValue,
    });

    if (apiError) {
      setApiError("");
    }

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!isValidFullName(formData.fullName)) {
      newErrors.fullName = "Please enter your full name";
    }

    if (!isValidStudentIndex(formData.studentIndex)) {
      newErrors.studentIndex = "Enter your 10-digit USTED student index (e.g. 5201010001)";
    }

    if (!isValidGhanaPhone(formData.phoneNumber)) {
      newErrors.phoneNumber = "Please enter a valid Ghana phone number (e.g. 024 123 4567)";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleContinue = async (e) => {
    e.preventDefault();
    setApiError("");

    if (!validateForm()) return;

    try {
      const patient = await run({
        fullName: formData.fullName.trim(),
        studentIndex: formData.studentIndex.trim(),
        phoneNumber: formData.phoneNumber.trim(),
        nhis: formData.nhisNumber.trim() || undefined,
      });

      updateFormData({
        patientId: patient.id || patient._id,
      });
      onNext();
    } catch (err) {
      if (!err.response) {
        setApiError(
          "Unable to connect to the server. Please check your network connection and try again."
        );
      } else if (err.response.status === 400) {
        setApiError(
          err.response.data?.error ||
            err.response.data?.message ||
            "Please check your details and try again."
        );
      } else if (err.response.status === 409) {
        setApiError(
          err.response.data?.error ||
            "We couldn't confirm these details. Please check them, or see reception for help."
        );
      } else {
        setApiError(
          err.response.data?.error ||
            err.response.data?.message ||
            "Something went wrong. Please try again."
        );
      }
    }
  };

  return (
    <main>
      <section className="card-clinical w-full p-6 sm:p-8">
        <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
          <Button variant="secondary" onClick={onBack} icon={<FaArrowLeft size={12} />}>
            Back
          </Button>
        </div>

        <div className="flex flex-col items-center justify-center text-center">
          <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#B7791F]">
            Personal Details
          </p>

          <h2 className="display-font mt-2 text-center text-2xl font-bold leading-tight text-[#66012B] sm:text-3xl">
            Your Details
          </h2>

          <span className="mt-2 rounded-full bg-[#EED5DF] px-3 py-1 text-xs font-semibold text-[#66012B]">
            Step 1 of 6
          </span>

          <p className="mt-3 max-w-xl text-center text-sm leading-6 text-gray-500">
            Please enter your student details. We will send your appointment
            reference by SMS.
          </p>
        </div>

        <form onSubmit={handleContinue} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="fullName"
              className="mb-1.5 block text-sm font-semibold text-[#66012B]"
            >
              Name <span className="text-red-500">*</span>
            </label>

            <input
              id="fullName"
              name="fullName"
              type="text"
              value={formData.fullName}
              onChange={handleChange}
              placeholder="e.g. Akosua Boateng"
              className={`w-full rounded-xl border px-4 py-3 text-sm outline-none transition focus:ring-2 focus:ring-[#8C003B]/20 ${
                errors.fullName
                  ? "border-red-400"
                  : "border-gray-200 focus:border-[#8C003B]"
              }`}
            />

            {errors.fullName && (
              <p className="mt-1 text-xs text-red-500">{errors.fullName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="studentIndex"
              className="mb-1.5 block text-sm font-semibold text-[#66012B]"
            >
              Student Index Number <span className="text-red-500">*</span>
            </label>

            <input
              id="studentIndex"
              name="studentIndex"
              type="text"
              inputMode="numeric"
              value={formData.studentIndex}
              onChange={handleChange}
              placeholder="e.g. 5201010001"
              maxLength={10}
              className={`w-full rounded-xl border px-4 py-3 text-sm outline-none transition focus:ring-2 focus:ring-[#8C003B]/20 ${
                errors.studentIndex
                  ? "border-red-400"
                  : "border-gray-200 focus:border-[#8C003B]"
              }`}
            />

            {errors.studentIndex && (
              <p className="mt-1 text-xs text-red-500">{errors.studentIndex}</p>
            )}
          </div>

          <div>
            <GhanaPhoneInput
              value={formData.phoneNumber}
              error={errors.phoneNumber}
              onChange={(nextValue) => {
                updateFormData({ phoneNumber: nextValue });
                if (apiError) setApiError("");
                if (errors.phoneNumber) {
                  setErrors((prev) => ({ ...prev, phoneNumber: "" }));
                }
              }}
            />
          </div>

          <div>
            <label
              htmlFor="nhisNumber"
              className="mb-1.5 block text-sm font-semibold text-[#66012B]"
            >
              NHIS Number{" "}
              <span className="font-normal text-gray-400">(optional)</span>
            </label>

            <input
              id="nhisNumber"
              name="nhisNumber"
              type="text"
              value={formData.nhisNumber}
              onChange={handleChange}
              placeholder="e.g. NHIS-000000000"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#8C003B] focus:ring-2 focus:ring-[#8C003B]/20"
            />
          </div>

          {apiError && (
            <p className="text-sm text-red-500 text-center">{apiError}</p>
          )}

          <Button
            type="submit"
            variant="accent"
            fullWidth
            loading={status === "loading"}
            loadingText="Saving..."
            icon={<FaArrowRight size={12} />}
            iconPosition="right"
          >
            Continue
          </Button>
        </form>
      </section>
    </main>
  );
};

export default PersonalDetails;