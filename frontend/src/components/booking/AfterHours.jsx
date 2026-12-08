export default function AfterHours({ onFindAppointment, onBookHospital, onHome }) {
  return (
    <div className="w-full rounded-3xl border border-[#EED5DF] bg-white p-6 text-center shadow-[0_20px_50px_rgba(140,0,59,0.09)] sm:p-8">
      <span className="inline-block rounded-full border border-[#D8DCD9] bg-[#F0F2F1] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#66706B]">
        Clinic closed
      </span>
      <h2 className="mt-4 text-2xl font-bold tracking-tight text-[#8C003B]">
        Kumasi Campus Clinic Is Closed
      </h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#66706B]">
        New USTED Kumasi Campus Clinic bookings are unavailable right now. The clinic
        operates Monday to Friday, 8:00 AM – 4:00 PM.
      </p>

      <div className="mt-6 rounded-2xl border border-[#F8B4B4] bg-[#FDF2F2] p-4 text-left text-xs leading-5 text-[#C53030]">
        <strong className="block text-[#9B2C2C]">For urgent or emergency medical needs</strong>
        Seek care at USTED-Mampong Campus Clinic (Campus Health Services Directorate,
        P.O. Box 40, Mampong-Ashanti) or call campus health support. Urgent care is open 24 hours.
        Call +233 50 161 3076.
      </div>

      <div className="mt-4 space-y-2 rounded-2xl border border-[#D8DCD9] bg-[#F7F8F7] p-4 text-left text-xs">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
          USTED Campus Health Services Directorate
        </p>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#66706B]">USTED Kumasi Campus Clinic</span>
          <span className="font-semibold text-[#111111]">Mon–Fri: 8:00 AM – 4:00 PM</span>
        </div>
        <p className="text-[#66706B]">Tanoso Main Campus, Kumasi (P.O. Box 1277)</p>
        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[#66706B]">USTED-Mampong Campus Clinic</span>
          <span className="font-semibold text-[#111111]">Open 24 hours</span>
        </div>
      </div>

      <div className="mt-6 space-y-2.5">
        <button
          type="button"
          onClick={onFindAppointment}
          className="w-full rounded-xl border border-[#EED5DF] px-6 py-3.5 text-sm font-semibold text-[#8C003B] hover:bg-[#FDF2F6]"
        >
          Find your existing appointment
        </button>
        <button
          type="button"
          onClick={onBookHospital}
          className="w-full rounded-xl bg-[#8C003B] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#AB0048]"
        >
          Book at Mampong Campus Clinic (24 hours)
        </button>
        <button
          type="button"
          onClick={onHome}
          className="w-full text-xs font-semibold text-[#8C003B] hover:underline"
        >
          Return to home
        </button>
      </div>
    </div>
  );
}
