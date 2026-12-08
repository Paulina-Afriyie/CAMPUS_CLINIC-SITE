"""Render crisp UML and architecture diagrams for Week 8 submission using Pillow."""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DIAG_DIR = ROOT / "docs" / "submission" / "diagrams"
DIAG_DIR.mkdir(parents=True, exist_ok=True)

MAROON = "#8C003B"
MAROON_DARK = "#66012B"
BLUSH = "#FCEBF2"
BORDER_PINK = "#E9B8CC"
GOLD_BG = "#FFF8E1"
GOLD_BORDER = "#B7791F"
SURFACE = "#F7F8F7"
GRAY_BORDER = "#CBD5E1"
TEXT = "#111111"
MUTED = "#475569"
WHITE = "#FFFFFF"


def load_font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


F_TITLE = load_font(True, 32)
F_HEAD = load_font(True, 21)
F_BOLD = load_font(True, 18)
F_BODY = load_font(False, 17)
F_SMALL = load_font(False, 15)


def centered_lines(draw: ImageDraw.ImageDraw, cx: int, y0: int, lines: list[tuple[str, ImageFont.FreeTypeFont, str]], line_gap: int = 7) -> None:
    y = y0
    for text, font, fill in lines:
        bbox = draw.textbbox((0, 0), text, font=font)
        w = bbox[2] - bbox[0]
        h = bbox[3] - bbox[1]
        draw.text((cx - w // 2, y), text, font=font, fill=fill)
        y += h + line_gap


def arrow_down(draw: ImageDraw.ImageDraw, x: int, y1: int, y2: int, color: str = MAROON, width: int = 3) -> None:
    draw.line([(x, y1), (x, y2)], fill=color, width=width)
    draw.polygon([(x, y2 + 2), (x - 8, y2 - 11), (x + 8, y2 - 11)], fill=color)


def arrow_horiz(draw: ImageDraw.ImageDraw, x1: int, x2: int, y: int, dashed: bool = False, color: str = MAROON) -> None:
    if not dashed:
        draw.line([(x1, y), (x2, y)], fill=color, width=3)
    else:
        step = 14
        direction = 1 if x2 > x1 else -1
        cur = x1
        while (cur < x2 and direction > 0) or (cur > x2 and direction < 0):
            nxt = cur + direction * 8
            if (direction > 0 and nxt > x2) or (direction < 0 and nxt < x2):
                nxt = x2
            draw.line([(cur, y), (nxt, y)], fill=color, width=2)
            cur += direction * step
    if x2 > x1:
        draw.polygon([(x2 + 2, y), (x2 - 11, y - 7), (x2 - 11, y + 7)], fill=color)
    else:
        draw.polygon([(x2 - 2, y), (x2 + 11, y - 7), (x2 + 11, y + 7)], fill=color)


def draw_box(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], fill: str, outline: str, lines: list[tuple[str, ImageFont.FreeTypeFont, str]], radius: int = 8) -> None:
    x1, y1, x2, y2 = box
    draw.rounded_rectangle([x1, y1, x2, y2], radius=radius, fill=fill, outline=outline, width=2)
    total_h = sum(draw.textbbox((0, 0), t, font=f)[3] - draw.textbbox((0, 0), t, font=f)[1] for t, f, _ in lines) + max(0, len(lines) - 1) * 6
    y_start = y1 + max(10, (y2 - y1 - total_h) // 2)
    centered_lines(draw, (x1 + x2) // 2, y_start, lines, line_gap=6)


def draw_cylinder(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], fill: str, outline: str, lines: list[tuple[str, ImageFont.FreeTypeFont, str]]) -> None:
    x1, y1, x2, y2 = box
    cap = 26
    draw.rectangle([x1, y1 + cap // 2, x2, y2 - cap // 2], fill=fill)
    draw.ellipse([x1, y2 - cap, x2, y2], fill=fill, outline=outline, width=2)
    draw.line([(x1, y1 + cap // 2), (x1, y2 - cap // 2)], fill=outline, width=2)
    draw.line([(x2, y1 + cap // 2), (x2, y2 - cap // 2)], fill=outline, width=2)
    draw.ellipse([x1, y1, x2, y1 + cap], fill=fill, outline=outline, width=2)
    total_h = sum(draw.textbbox((0, 0), t, font=f)[3] - draw.textbbox((0, 0), t, font=f)[1] for t, f, _ in lines) + max(0, len(lines) - 1) * 5
    y_start = y1 + cap + max(6, (y2 - y1 - cap - cap // 2 - total_h) // 2)
    centered_lines(draw, (x1 + x2) // 2, y_start, lines, line_gap=5)


def render_architecture() -> Path:
    w, h = 1520, 1740
    img = Image.new("RGB", (w, h), WHITE)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([14, 14, w - 14, h - 14], radius=16, fill=WHITE, outline=BORDER_PINK, width=4)
    centered_lines(draw, w // 2, 40, [("Figure 1: YɛnCare System Architecture & External Integrations", F_TITLE, MAROON)])

    # Client tier
    draw.rounded_rectangle([240, 110, 1280, 340], radius=10, fill=SURFACE, outline=GRAY_BORDER, width=2)
    centered_lines(draw, w // 2, 124, [("Client Tier (React 19 + TailwindCSS v4 + Vite)", F_BOLD, TEXT)])
    draw_box(
        draw,
        (285, 168, 745, 315),
        BLUSH,
        MAROON,
        [
            ("Public Web Client (frontend :5173)", F_BOLD, MAROON_DARK),
            ("Booking, Queue, Clinic Activity, Staff Portal", F_BODY, TEXT),
        ],
    )
    draw_box(
        draw,
        (785, 168, 1240, 315),
        BLUSH,
        MAROON,
        [
            ("Interactive Prototype Simulator", F_BOLD, MAROON_DARK),
            ("(ui/prototype :5174)", F_BOLD, MAROON_DARK),
            ("30-Screen Clinical Walkthrough & Toolbar", F_BODY, TEXT),
        ],
    )

    # Connector Client -> API
    draw.line([(515, 315), (515, 452)], fill=MAROON, width=3)
    draw.line([(1012, 315), (1012, 390), (515, 390)], fill=MAROON, width=3)
    draw_box(
        draw,
        (345, 368, 685, 424),
        GOLD_BG,
        GOLD_BORDER,
        [("REST + SSE + X-Booking-Phone / JWT", F_SMALL, MAROON_DARK)],
        radius=6,
    )
    arrow_down(draw, 515, 424, 466)

    # Backend tier
    draw.rounded_rectangle([90, 465, 1430, 1245], radius=10, fill=SURFACE, outline=GRAY_BORDER, width=2)
    centered_lines(draw, w // 2, 480, [("Backend Tier (Node.js 22.5+ + Express 4, Port :4000)", F_BOLD, TEXT)])

    draw_box(
        draw,
        (280, 525, 750, 645),
        BLUSH,
        MAROON,
        [
            ("Security Middleware", F_BOLD, MAROON_DARK),
            ("CORS, Rate Limiter, Payload Sanitizer, JWT Guard", F_BODY, TEXT),
        ],
    )
    arrow_down(draw, 515, 645, 700)
    draw_box(
        draw,
        (280, 702, 750, 822),
        BLUSH,
        MAROON,
        [
            ("HTTP Routers", F_BOLD, MAROON_DARK),
            ("/api/patients, /api/appointments, /api/queue, /api/auth", F_BODY, TEXT),
        ],
    )
    arrow_down(draw, 515, 822, 878)
    draw_box(
        draw,
        (260, 880, 770, 1020),
        BLUSH,
        MAROON,
        [
            ("Domain Services", F_BOLD, MAROON_DARK),
            ("bookAppointment, appointmentOps,", F_BODY, TEXT),
            ("queueEngine, otpService", F_BODY, TEXT),
        ],
    )

    # Services -> SQLite (left) & SMS (right)
    draw.line([(360, 1020), (310, 1075), (310, 1370)], fill=MAROON, width=3)
    draw_box(
        draw,
        (135, 1085, 485, 1160),
        GOLD_BG,
        GOLD_BORDER,
        [
            ("sqliteModel ORM &", F_SMALL, MAROON_DARK),
            ("BEGIN IMMEDIATE Transactions", F_SMALL, MAROON_DARK),
        ],
        radius=6,
    )
    arrow_down(draw, 310, 1160, 1388)

    draw.line([(670, 1020), (910, 1088)], fill=MAROON, width=3)
    arrow_down(draw, 910, 1068, 1098)
    draw_box(
        draw,
        (680, 1100, 1140, 1210),
        BLUSH,
        MAROON,
        [
            ("SMS Abstraction Layer", F_BOLD, MAROON_DARK),
            ("backend/src/sms/sendSms.js", F_BODY, TEXT),
        ],
    )

    # Data & External Services Tier
    draw.rounded_rectangle([90, 1335, 1430, 1690], radius=10, fill=SURFACE, outline=GRAY_BORDER, width=2)

    draw_cylinder(
        draw,
        (135, 1392, 485, 1660),
        BLUSH,
        MAROON,
        [
            ("SQLite (node:sqlite WAL)", F_BOLD, MAROON_DARK),
            ("patients, appointments,", F_BODY, TEXT),
            ("time_slots, clinicians,", F_BODY, TEXT),
            ("rooms, staff_users,", F_BODY, TEXT),
            ("audit_logs, queue_counters", F_BODY, TEXT),
        ],
    )

    sms_targets = [
        (530, 810, "Africa's Talking Sandbox"),
        (835, 1105, "mNotify SMS API v2"),
        (1130, 1395, "Mock Console SMS"),
    ]
    for sx1, sx2, label in sms_targets:
        cx = (sx1 + sx2) // 2
        draw.line([(910, 1210), (910, 1285), (cx, 1285)], fill=MAROON, width=3)
        arrow_down(draw, cx, 1285, 1472)
        draw_box(draw, (sx1, 1474, sx2, 1554), BLUSH, MAROON, [(label, F_BODY, MAROON_DARK)])

    draw.rectangle([w // 2 - 160, 1344, w // 2 + 160, 1380], fill=SURFACE)
    centered_lines(draw, w // 2, 1348, [("Data & External Services Tier", F_BOLD, TEXT)])

    out = DIAG_DIR / "01_system_architecture.png"
    img.save(out, format="PNG")
    return out


def draw_uml_class(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, title: str, attrs: list[str]) -> tuple[int, int, int, int]:
    header_h = 46
    line_h = 26
    body_h = max(44, len(attrs) * line_h + 22)
    footer_h = 24
    x2, y2 = x + w, y + header_h + body_h + footer_h
    draw.rectangle([x, y, x2, y2], fill=BLUSH, outline=MAROON, width=2)
    draw.line([(x, y + header_h), (x2, y + header_h)], fill=MAROON, width=2)
    draw.line([(x, y + header_h + body_h), (x2, y + header_h + body_h)], fill=MAROON, width=2)
    centered_lines(draw, x + w // 2, y + 11, [(title, F_BOLD, MAROON_DARK)])
    cy = y + header_h + 12
    for attr in attrs:
        draw.text((x + 14, cy), attr, font=F_SMALL, fill=TEXT)
        cy += line_h
    return (x, y, x2, y2)


def render_class_diagram() -> Path:
    w, h = 1320, 1930
    img = Image.new("RGB", (w, h), WHITE)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([14, 14, w - 14, h - 14], radius=16, fill=WHITE, outline=BORDER_PINK, width=4)
    centered_lines(draw, w // 2, 40, [("Figure 2: YɛnCare Domain Model Class Diagram (SQLite Schema)", F_TITLE, MAROON)])

    room_b = draw_uml_class(
        draw, 190, 120, 320, "Room",
        ["+String _id (PK)", "+String name", "+String clinicSite", "+String tokenPrefix"],
    )
    staff_b = draw_uml_class(
        draw, 595, 110, 560, "StaffUser",
        [
            "+String _id (PK)",
            "+String staffId",
            "+String name",
            "+String email",
            '+String role "RECEPTIONIST | DOCTOR | ADMIN"',
            "+String clinicianId (FK)",
            "+String clinicSite",
        ],
    )
    clin_b = draw_uml_class(
        draw, 445, 470, 360, "Clinician",
        [
            "+String _id (PK)",
            "+String name",
            "+String specialty",
            "+String clinicSite",
            "+String roomId (FK)",
            "+Boolean available",
        ],
    )
    pat_b = draw_uml_class(
        draw, 95, 840, 360, "Patient",
        [
            "+String _id (PK)",
            "+String fullName",
            '+String studentIndex "10 digits"',
            '+String phone "+233..."',
            "+String nhisNumber",
        ],
    )
    slot_b = draw_uml_class(
        draw, 505, 830, 370, "TimeSlot",
        [
            "+String _id (PK)",
            "+String clinicianId (FK)",
            "+String roomId (FK)",
            '+String date "YYYY-MM-DD"',
            '+String startTime "HH:mm"',
            "+Boolean isBooked",
            "+String appointmentId (FK)",
        ],
    )
    appt_b = draw_uml_class(
        draw, 290, 1190, 410, "Appointment",
        [
            "+String _id (PK)",
            '+String referenceCode "YC-XXXX"',
            "+String patientId (FK)",
            "+String clinicianId (FK)",
            "+String roomId (FK)",
            "+String timeSlotId (FK)",
            "+String status",
            "+String appointmentDate / Time",
            "+String queueToken",
            "+String verificationStatus",
        ],
    )
    audit_b = draw_uml_class(
        draw, 290, 1625, 410, "AuditLog",
        [
            "+String _id (PK)",
            "+String appointmentId (FK)",
            "+String action",
            '+String actorType "PATIENT | STAFF"',
            "+String actorId",
            "+String reason",
            "+Date createdAt",
        ],
    )

    # Relationships
    # Room -> Clinician
    draw.line([(350, room_b[3]), (350, 560), (clin_b[0], 560)], fill=MAROON, width=2)
    arrow_horiz(draw, clin_b[0] - 25, clin_b[0], 560)
    draw.text((310, 395), "1   hosts   0..*", font=F_SMALL, fill=MAROON_DARK)

    # StaffUser -> Clinician
    draw.line([(875, staff_b[3]), (875, 560), (clin_b[2], 560)], fill=MAROON, width=2)
    arrow_horiz(draw, clin_b[2] + 25, clin_b[2], 560)
    draw.text((835, 395), "0..1  mapsTo  0..1", font=F_SMALL, fill=MAROON_DARK)

    # Clinician -> TimeSlot
    arrow_down(draw, 625, clin_b[3], slot_b[1] - 4)
    draw.text((640, 745), "1  offers  0..*", font=F_SMALL, fill=MAROON_DARK)

    # Patient -> Appointment
    draw.line([(275, pat_b[3]), (275, 1280), (appt_b[0], 1280)], fill=MAROON, width=2)
    arrow_horiz(draw, appt_b[0] - 22, appt_b[0], 1280)
    draw.text((235, 1110), "1  books  0..*", font=F_SMALL, fill=MAROON_DARK)

    # TimeSlot -> Appointment
    draw.line([(690, slot_b[3]), (690, 1140), (540, 1140), (540, appt_b[1] - 4)], fill=MAROON, width=2)
    arrow_down(draw, 540, appt_b[1] - 22, appt_b[1] - 4)
    draw.text((575, 1110), "0..1  reserves  0..1", font=F_SMALL, fill=MAROON_DARK)

    # Appointment -> AuditLog
    arrow_down(draw, 495, appt_b[3], audit_b[1] - 4)
    draw.text((512, (appt_b[3] + audit_b[1]) // 2 - 10), "1  logs  0..*", font=F_SMALL, fill=MAROON_DARK)

    out = DIAG_DIR / "02_domain_class_diagram.png"
    img.save(out, format="PNG")
    return out


def render_sequence_diagram() -> Path:
    w, h = 1660, 1280
    img = Image.new("RGB", (w, h), WHITE)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([14, 14, w - 14, h - 14], radius=16, fill=WHITE, outline=BORDER_PINK, width=4)
    centered_lines(draw, w // 2, 36, [("Figure 3: Student Booking, Verification & Queue Call-Next Sequence", F_TITLE, MAROON)])

    actors = [
        (135, "Student"),
        (405, "Public Web UI (:5173)"),
        (715, "Express API (:4000)"),
        (1005, "SQLite Database"),
        (1275, "SMS Gateway\n(AT/mNotify/Mock)"),
        (1530, "Reception &\nDoctor"),
    ]

    top_y = 115
    bot_y = 1170
    for ax, label in actors:
        draw.line([(ax, top_y + 52), (ax, bot_y)], fill=MAROON, width=2)
        lines = [(ln, F_SMALL, MAROON_DARK) for ln in label.split("\n")]
        box_w = 195 if "SMS" in label or "Web" in label else 160
        if "Student" in label or "Reception" in label:
            box_w = 145
        draw_box(draw, (ax - box_w // 2, top_y, ax + box_w // 2, top_y + 56), BLUSH, MAROON, lines, radius=6)
        draw_box(draw, (ax - box_w // 2, bot_y, ax + box_w // 2, bot_y + 56), BLUSH, MAROON, lines, radius=6)

    steps = [
        (0, 1, 210, False, "Enter Name, 10-digit Index, Ghana Phone"),
        (1, 2, 260, False, "POST /api/patients"),
        (2, 3, 310, False, "Find-or-create Patient (10-digit check)"),
        (3, 2, 355, True, "Patient ID"),
        (2, 1, 400, True, "200 OK { id }"),
        (0, 1, 450, False, "Pick Clinic, Service, Doctor, Slot & Confirm"),
        (1, 2, 500, False, "POST /api/appointments"),
        (2, 3, 550, False, "Check <= 2 active & lock TimeSlot (SQLite Tx)"),
        (3, 2, 595, True, "Appointment created (YC-XXXX)"),
        (2, 4, 645, False, 'sendSms(phone, "Appointment Confirmed: YC-XXXX")'),
        (2, 1, 690, True, '201 Created { referenceCode: "YC-XXXX" }'),
    ]

    for a, b, y, dashed, label in steps:
        x1, x2 = actors[a][0], actors[b][0]
        arrow_horiz(draw, x1, x2, y, dashed=dashed)
        cx = (x1 + x2) // 2
        bbox = draw.textbbox((0, 0), label, font=F_SMALL)
        tw = bbox[2] - bbox[0]
        draw.rectangle([cx - tw // 2 - 4, y - 22, cx + tw // 2 + 4, y - 4], fill=WHITE)
        draw.text((cx - tw // 2, y - 22), label, font=F_SMALL, fill=TEXT)

    # Note bar
    draw_box(
        draw,
        (95, 725, 1575, 764),
        GOLD_BG,
        GOLD_BORDER,
        [("Visit Day Check-in & Consultation", F_SMALL, MAROON_DARK)],
        radius=4,
    )

    steps2 = [
        (0, 1, 800, False, 'Click "I\'ve arrived"'),
        (1, 2, 845, False, "POST /api/appointments/:ref/arrive"),
        (5, 1, 890, False, "Inspect physical USTED Student ID card"),
        (1, 2, 935, False, "POST /api/appointments/:id/verify-student (JWT)"),
        (2, 3, 980, False, "Assign queueToken & enqueue (WAITING)"),
        (5, 1, 1025, False, 'Doctor clicks "Call Next" -> POST /api/queue/call-next'),
        (2, 3, 1070, False, "Transition top WAITING -> CALLED"),
        (2, 4, 1115, False, 'sendSms(phone, "Your turn at Room X")'),
    ]
    for a, b, y, dashed, label in steps2:
        x1, x2 = actors[a][0], actors[b][0]
        arrow_horiz(draw, x1, x2, y, dashed=dashed)
        cx = (x1 + x2) // 2
        bbox = draw.textbbox((0, 0), label, font=F_SMALL)
        tw = bbox[2] - bbox[0]
        draw.rectangle([cx - tw // 2 - 4, y - 20, cx + tw // 2 + 4, y - 2], fill=WHITE)
        draw.text((cx - tw // 2, y - 20), label, font=F_SMALL, fill=TEXT)

    out = DIAG_DIR / "03_booking_queue_sequence.png"
    img.save(out, format="PNG")
    return out


if __name__ == "__main__":
    print("Rendered:", render_architecture())
    print("Rendered:", render_class_diagram())
    print("Rendered:", render_sequence_diagram())
