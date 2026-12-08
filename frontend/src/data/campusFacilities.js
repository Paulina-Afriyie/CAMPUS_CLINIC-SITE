import ustedClinicPhoto from "../assets/facilities/usted-clinic.jpg";

/** Official USTED campus health facilities shown on the public homepage. */

export const CAMPUS_FACILITIES = [
  {
    id: "knust-hospital",
    name: "USTED-Mampong Campus Clinic",
    org: "Campus Health Services Directorate",
    kind: "Campus health facility",
    status: "Open 24 hours",
    photo: null,
    photoAlt: "USTED-Mampong Campus Clinic",
    location: "Asante Mampong Campus (P.O. Box 40, Mampong-Ashanti)",
    plusCode: null,
    description:
      "Campus medical facility serving students, university staff, and the Mampong-Ashanti community with 24-hour urgent & OPD support.",
    services: ["OPD", "Emergency", "Maternity", "Follow-up", "Dressing"],
    hoursLabel: "Open 24 hours",
    specialistNote: "Outpatient consultations from 8:00 AM (Mon–Fri); urgent care available 24/7.",
    departments: [
      { name: "Triage & Emergency", ext: "Main Desk" },
      { name: "OPD Room 1", ext: "Room H1" },
      { name: "OPD Room 2", ext: "Room H2" },
      { name: "Dispensary", ext: "Pharmacy" },
    ],
    phone: "+233 50 161 3076",
    otherPhones: ["+233 20 161 3082"],
    whatsapp: null,
    email: "registrarm@usted.edu.gh",
    website: "https://usted.edu.gh/",
    extensionsUrl: null,
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=USTED%20Mampong%20Ashanti%20Ghana",
    bookable: true,
  },
  {
    id: "students-clinic",
    name: "USTED Kumasi Campus Clinic",
    org: "Campus Health Services Directorate",
    kind: "University Clinic (NHIS Accredited)",
    status: "Mon–Fri, 8–4",
    photo: ustedClinicPhoto,
    photoAlt: "USTED University Clinic signboard at Tanoso Main Campus, Kumasi",
    location: "Tanoso Main Campus, Kumasi (P.O. Box 1277, Kumasi)",
    plusCode: null,
    description:
      "OPD, 24-hour emergency, laboratory, pharmacy, ambulance, eye/dental/ENT, antenatal, and ultrasound/X-ray care at USTED's main campus in Tanoso, Kumasi.",
    services: [
      "General OPD",
      "24h Emergency",
      "Laboratory",
      "Pharmacy",
      "Eye / Dental / ENT",
      "Antenatal & Ultrasound",
    ],
    hoursLabel: "Monday to Friday, 8:00 AM – 4:00 PM (24h Emergency)",
    specialistNote: "NHIS accredited. Book outpatient appointments on YɛnCare and track your live queue.",
    departments: [
      { name: "Nurses' station", ext: "Reception" },
      { name: "Consulting room 1", ext: "Room 1" },
      { name: "Consulting room 2", ext: "Room 2" },
      { name: "Pharmacy", ext: "Dispensary" },
    ],
    phone: "+233 32 249 3283",
    otherPhones: ["+233 20 511 1906", "+233 20 472 3348"],
    whatsapp: null,
    email: "registrar@usted.edu.gh",
    website: "https://usted.edu.gh/",
    extensionsUrl: null,
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=USTED%20Tanoso%20Kumasi%20Ghana",
    bookable: true,
  },
];
