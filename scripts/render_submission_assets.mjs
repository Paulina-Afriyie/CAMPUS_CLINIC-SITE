import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SUB_DIR = path.join(ROOT, 'docs', 'submission');
const DIAG_DIR = path.join(SUB_DIR, 'diagrams');
const PDF_DIR = path.join(SUB_DIR, 'pdf');

fs.mkdirSync(DIAG_DIR, { recursive: true });
fs.mkdirSync(PDF_DIR, { recursive: true });

const DIAGRAMS = [
  {
    file: '01_system_architecture.png',
    title: 'Figure 1: YɛnCare System Architecture & External Integrations',
    code: `flowchart TB
    subgraph Clients["Client Tier (React 19 + TailwindCSS v4 + Vite)"]
        WebApp["Public Web Client (frontend :5173)<br/>Booking, Queue, Clinic Activity, Staff Portal"]
        ProtoApp["Interactive Prototype Simulator (ui/prototype :5174)<br/>30-Screen Clinical Walkthrough & Toolbar"]
    end

    subgraph Api["Backend Tier (Node.js + Express 4, Port :4000)"]
        Security["Security Middleware<br/>CORS, Rate Limiter, NoSQL Sanitizer, JWT Guard"]
        Routes["HTTP Routers<br/>/api/patients, /api/appointments, /api/queue, /api/auth"]
        Services["Domain Services<br/>bookAppointment, appointmentOps, queueEngine, otpService"]
        SmsEngine["SMS Abstraction Layer<br/>backend/src/sms/sendSms.js"]
    end

    subgraph DataAndExternal["Data & External Services Tier"]
        DB[("SQLite (node:sqlite)<br/>patients, appointments, time_slots, clinicians,<br/>rooms, staff_users, audit_logs, queue_counters")]
        AT["Africa's Talking Sandbox"]
        MNotify["mNotify SMS API v2"]
        MockSMS["Mock Console SMS"]
    end

    WebApp -->|"REST + SSE + X-Booking-Phone / JWT"| Security
    Security --> Routes --> Services
    Services -->|"SQLite Model Engine & Transactions"| DB
    Services --> SmsEngine
    SmsEngine --> AT
    SmsEngine --> MNotify
    SmsEngine --> MockSMS`,
  },
  {
    file: '02_domain_class_diagram.png',
    title: 'Figure 2: YɛnCare Domain Model Class Diagram',
    code: `classDiagram
    class Patient {
        +ObjectId _id
        +String fullName
        +String studentIndex "10 digits"
        +String phone "+233..."
        +String nhisNumber
    }

    class StaffUser {
        +ObjectId _id
        +String staffId
        +String name
        +String email
        +String role "RECEPTIONIST | DOCTOR | ADMIN"
        +ObjectId clinicianId
        +String[] clinicSites
    }

    class Room {
        +ObjectId _id
        +String name
        +String clinicSite
        +String tokenPrefix
    }

    class Clinician {
        +ObjectId _id
        +String name
        +String specialty
        +String clinicSite
        +ObjectId roomId
        +Boolean available
    }

    class TimeSlot {
        +ObjectId _id
        +String clinicSite
        +String date "YYYY-MM-DD"
        +String startTime "HH:mm"
        +Boolean isBooked
        +ObjectId appointmentId
    }

    class Appointment {
        +ObjectId _id
        +String referenceCode "YC-XXXX"
        +String status
        +String clinicSite
        +String visitType
        +String appointmentDate
        +String appointmentTime
        +String queueToken
        +String verificationStatus
    }

    class AuditLog {
        +ObjectId _id
        +ObjectId appointmentId
        +String action
        +String actorType "PATIENT | STAFF"
        +String actorId
        +String reason
        +Date createdAt
    }

    Patient "1" --> "0..*" Appointment : books
    Clinician "1" --> "0..*" TimeSlot : offers
    Room "1" --> "0..*" Clinician : hosts
    TimeSlot "0..1" --> "0..1" Appointment : reserves
    Appointment "1" --> "0..*" AuditLog : logs
    StaffUser "0..1" --> "0..1" Clinician : mapsTo`,
  },
  {
    file: '03_booking_queue_sequence.png',
    title: 'Figure 3: Student Booking, Verification & Queue Call-Next Sequence',
    code: `sequenceDiagram
    actor Student
    participant UI as Public Web UI (:5173)
    participant API as Express API (:4000)
    participant DB as SQLite Database
    participant SMS as SMS Gateway (AT/mNotify/Mock)
    actor Staff as Reception & Doctor

    Student->>UI: Enter Name, 10-digit Index, Ghana Phone
    UI->>API: POST /api/patients
    API->>DB: Find-or-create Patient (validate 10 digits)
    DB-->>API: Patient ID
    API-->>UI: 200 OK { id }

    Student->>UI: Pick Clinic, Service, Doctor, Slot & Confirm
    UI->>API: POST /api/appointments
    API->>DB: Check <= 2 active bookings & lock TimeSlot
    DB-->>API: Appointment created (YC-XXXX)
    API->>SMS: sendSms(phone, "Appointment Confirmed: YC-XXXX")
    API-->>UI: 201 Created { referenceCode: "YC-XXXX" }

    Note over Student,Staff: Visit Day Check-in & Consultation
    Student->>UI: Click "I've arrived"
    UI->>API: POST /api/appointments/:ref/arrive
    Staff->>UI: Inspect physical USTED Student ID card
    UI->>API: POST /api/appointments/:id/verify-student (JWT)
    API->>DB: Assign queueToken & enqueue (WAITING)
    Staff->>UI: Doctor clicks "Call Next"
    UI->>API: POST /api/queue/call-next
    API->>DB: Transition top WAITING -> CALLED
    API->>SMS: sendSms(phone, "Your turn at Room X")`,
  },
  {
    file: '04_appointment_state_machine.png',
    title: 'Figure 4: Appointment & Virtual Queue State Machine',
    code: `stateDiagram-v2
    [*] --> BOOKED : Online Booking Confirmed (YC-XXXX)
    [*] --> WAITING : Walk-in Intake (W-XXX)
    BOOKED --> CHECKED_IN : Student Verified / Desk Check-In
    BOOKED --> CANCELLED : Patient (OTP) or Staff Cancel (Slot Released)
    BOOKED --> NO_SHOW : Marked Missed After 15m Grace (Slot Released)
    CHECKED_IN --> WAITING : Admitted to Room Queue
    WAITING --> CALLED : Doctor Calls Next Patient (SMS Sent)
    CALLED --> COMPLETED : Consultation Finished (Discharge SMS)
    CALLED --> NO_SHOW : Patient Unreachable After Call`,
  },
];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inlineMdToHtml(text) {
  let out = escapeHtml(text);
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, src) => {
    let resolved = src;
    if (src.startsWith('./') || !src.startsWith('http')) {
      const imgPath = path.resolve(SUB_DIR, src);
      if (fs.existsSync(imgPath)) {
        const b64 = fs.readFileSync(imgPath).toString('base64');
        resolved = `data:image/png;base64,${b64}`;
      }
    }
    return `<figure class="diagram-figure"><img src="${resolved}" alt="${alt}" /><figcaption>${alt}</figcaption></figure>`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<span class="doc-link">$1</span>');
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inCode = false;
  let codeLines = [];
  let inTable = false;
  let tableRows = [];
  let listType = null;

  const flushList = () => {
    if (listType) {
      html.push(listType === 'ul' ? '</ul>' : '</ol>');
      listType = null;
    }
  };

  const flushTable = () => {
    if (!inTable || tableRows.length === 0) return;
    const parseRow = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    const header = parseRow(tableRows[0]);
    const bodyRows = tableRows.slice(2).map(parseRow);
    html.push('<table><thead><tr>');
    for (const h of header) html.push(`<th>${inlineMdToHtml(h)}</th>`);
    html.push('</tr></thead><tbody>');
    for (const row of bodyRows) {
      html.push('<tr>');
      for (let i = 0; i < header.length; i += 1) {
        html.push(`<td>${inlineMdToHtml(row[i] ?? '')}</td>`);
      }
      html.push('</tr>');
    }
    html.push('</tbody></table>');
    inTable = false;
    tableRows = [];
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];

    if (line.trim().startsWith('```')) {
      flushList();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (line.trim().startsWith('|')) {
      flushList();
      inTable = true;
      tableRows.push(line);
      continue;
    }
    if (inTable) flushTable();

    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      flushList();
      html.push('<hr />');
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      flushList();
      const level = hMatch[1].length;
      html.push(`<h${level}>${inlineMdToHtml(hMatch[2])}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushList();
      html.push(`<blockquote>${inlineMdToHtml(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${inlineMdToHtml(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${inlineMdToHtml(olMatch[1])}</li>`);
      continue;
    }

    flushList();
    if (/^!\[/.test(trimmed)) {
      html.push(inlineMdToHtml(trimmed));
    } else {
      html.push(`<p>${inlineMdToHtml(trimmed)}</p>`);
    }
  }
  flushList();
  flushTable();

  return html.join('\n');
}

function wrapDocumentHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 18mm 16mm 18mm 16mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 10pt;
    line-height: 1.5;
    color: #1A1A1A;
    margin: 0;
  }
  .banner {
    background: linear-gradient(135deg, #8C003B 0%, #66012B 100%);
    color: #FFFFFF;
    padding: 14px 18px;
    border-radius: 8px;
    border-bottom: 4px solid #FFC712;
    margin-bottom: 16px;
  }
  .banner .kicker {
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 1.4px;
    text-transform: uppercase;
    color: #FFC712;
    margin-bottom: 4px;
  }
  .banner .doc-title {
    font-size: 16pt;
    font-weight: 700;
    margin: 0;
  }
  h1 { display: none; }
  h2 {
    color: #8C003B;
    font-size: 13pt;
    border-bottom: 1.5px solid #E9B8CC;
    padding-bottom: 4px;
    margin: 18px 0 8px 0;
    break-after: avoid;
  }
  h3 {
    color: #66012B;
    font-size: 11pt;
    margin: 14px 0 6px 0;
    break-after: avoid;
  }
  h4 {
    color: #333333;
    font-size: 10pt;
    margin: 10px 0 4px 0;
    break-after: avoid;
  }
  p { margin: 5px 0 8px 0; }
  ul, ol { margin: 5px 0 10px 0; padding-left: 20px; }
  li { margin: 3px 0; }
  hr { border: none; border-top: 1px solid #E5E7EB; margin: 14px 0; }
  blockquote {
    margin: 10px 0;
    padding: 10px 14px;
    background: #FCEBF2;
    border-left: 4px solid #8C003B;
    border-radius: 4px;
    color: #4A0D27;
  }
  code {
    font-family: Consolas, "Courier New", monospace;
    font-size: 8.8pt;
    background: #F4F5F6;
    padding: 1px 4px;
    border-radius: 3px;
    color: #66012B;
  }
  pre {
    background: #F8F9FA;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    padding: 10px 12px;
    overflow-x: hidden;
    white-space: pre-wrap;
    font-size: 8.5pt;
    break-inside: avoid;
  }
  pre code { background: none; padding: 0; color: #1E293B; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px 0;
    font-size: 8.8pt;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th {
    background: #8C003B;
    color: #FFFFFF;
    text-align: left;
    padding: 7px 8px;
    font-weight: 600;
    border: 1px solid #66012B;
  }
  td {
    padding: 6px 8px;
    border: 1px solid #E2D4DA;
    vertical-align: top;
  }
  tbody tr:nth-child(even) { background: #FFF9FB; }
  .diagram-figure {
    margin: 10px 0 16px 0;
    padding: 10px;
    border: 1px solid #E9B8CC;
    border-radius: 8px;
    background: #FFFFFF;
    text-align: center;
    break-inside: avoid;
  }
  .diagram-figure img {
    max-width: 100%;
    max-height: 215mm;
    height: auto;
    display: block;
    margin: 0 auto;
  }
  .diagram-figure figcaption {
    margin-top: 6px;
    font-size: 8.5pt;
    font-weight: 600;
    color: #66012B;
  }
  .doc-link { color: #8C003B; font-weight: 600; }
</style>
</head>
<body>
  <div class="banner">
    <div class="kicker">YɛnCare • USTED Campus Health Platform • Week 8 Submission</div>
    <div class="doc-title">${escapeHtml(title)}</div>
  </div>
  ${bodyHtml}
</body>
</html>`;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  // 1. Render Mermaid diagrams to high-res PNGs
  const diagPage = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
  await diagPage.setContent(`<!DOCTYPE html>
  <html><head><meta charset="UTF-8" />
  <style>
    body { margin: 0; padding: 32px; background: #ffffff; font-family: "Segoe UI", Arial, sans-serif; }
    #wrap { display: inline-block; padding: 24px; background: #ffffff; border: 2px solid #E9B8CC; border-radius: 12px; }
    #title { font-size: 18px; font-weight: 700; color: #8C003B; margin-bottom: 16px; text-align: center; }
  </style>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
  </head><body>
    <div id="wrap"><div id="title"></div><div id="graph"></div></div>
    <script>
      mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        themeVariables: {
          primaryColor: '#FCEBF2',
          primaryBorderColor: '#8C003B',
          primaryTextColor: '#111111',
          lineColor: '#8C003B',
          secondaryColor: '#FFF8E1',
          secondaryBorderColor: '#B7791F',
          tertiaryColor: '#F7F8F7',
          actorBkg: '#FCEBF2',
          actorBorder: '#8C003B',
          actorTextColor: '#66012B',
          noteBkgColor: '#FFF8E1',
          noteBorderColor: '#B7791F',
          fontFamily: 'Segoe UI, Arial, sans-serif'
        }
      });
      window.renderDiagram = async (id, title, code) => {
        document.getElementById('title').textContent = title;
        const { svg } = await mermaid.render(id, code);
        document.getElementById('graph').innerHTML = svg;
      };
    </script>
  </body></html>`, { waitUntil: 'load', timeout: 30000 });

  for (let i = 0; i < DIAGRAMS.length; i += 1) {
    const d = DIAGRAMS[i];
    await diagPage.evaluate(({ id, title, code }) => window.renderDiagram(id, title, code), {
      id: `diag_${i}`,
      title: d.title,
      code: d.code,
    });
    await diagPage.waitForTimeout(250);
    const outPath = path.join(DIAG_DIR, d.file);
    await diagPage.locator('#wrap').screenshot({ path: outPath });
    console.log(`[PNG] Generated ${path.relative(ROOT, outPath)}`);
  }
  await diagPage.close();

  // 2. Replace Mermaid blocks in 01_FINAL_SRS_AND_DESIGN.md with image links so MD + PDF + DOCX all show PNGs cleanly
  const srsPath = path.join(SUB_DIR, '01_FINAL_SRS_AND_DESIGN.md');
  let srsText = fs.readFileSync(srsPath, 'utf8');
  if (srsText.includes('```mermaid')) {
    const replacements = [
      {
        heading: '### 2.1 System Architecture & Component Diagram (`flowchart`)',
        alt: 'Figure 1: YɛnCare System Architecture & External Integrations',
        img: './diagrams/01_system_architecture.png',
      },
      {
        heading: '### 2.2 Domain Class Diagram (`classDiagram`)',
        alt: 'Figure 2: YɛnCare Domain Model Class Diagram',
        img: './diagrams/02_domain_class_diagram.png',
      },
      {
        heading: '### 2.3 Core Booking & Queue Sequence Diagram (`sequenceDiagram`)',
        alt: 'Figure 3: Student Booking, Verification & Queue Call-Next Sequence',
        img: './diagrams/03_booking_queue_sequence.png',
      },
      {
        heading: '### 2.4 Appointment & Virtual Queue State Diagram (`stateDiagram-v2`)',
        alt: 'Figure 4: Appointment & Virtual Queue State Machine',
        img: './diagrams/04_appointment_state_machine.png',
      },
    ];
    let idx = 0;
    srsText = srsText.replace(/```mermaid[\s\S]*?```/g, () => {
      const meta = replacements[idx];
      idx += 1;
      return `![${meta.alt}](${meta.img})`;
    });
    srsText = srsText
      .replace(' (`flowchart`)', '')
      .replace(' (`classDiagram`)', '')
      .replace(' (`sequenceDiagram`)', '')
      .replace(' (`stateDiagram-v2`)', '');
    fs.writeFileSync(srsPath, srsText, 'utf8');
    console.log('[MD] Embedded diagram PNG links into 01_FINAL_SRS_AND_DESIGN.md');
  }

  // 3. Render all 6 submission Markdown files to A4 PDFs
  const mdFiles = fs
    .readdirSync(SUB_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort();

  const pdfPage = await browser.newPage();
  for (const file of mdFiles) {
    const md = fs.readFileSync(path.join(SUB_DIR, file), 'utf8');
    const titleMatch = md.match(/^#\s+(.+)$/m);
    const title = titleMatch ? titleMatch[1].trim() : file.replace(/\.md$/, '');
    const bodyHtml = markdownToHtml(md);
    const fullHtml = wrapDocumentHtml(title, bodyHtml);
    await pdfPage.setContent(fullHtml, { waitUntil: 'load', timeout: 30000 });
    const pdfName = file.replace(/\.md$/, '.pdf');
    const pdfPath = path.join(PDF_DIR, pdfName);
    await pdfPage.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        '<div style="width:100%;font-size:8px;color:#64748b;padding:0 16mm;display:flex;justify-content:space-between;font-family:Segoe UI,Arial,sans-serif;"><span>YɛnCare — USTED Group Project (Week 8)</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
      margin: { top: '16mm', right: '15mm', bottom: '18mm', left: '15mm' },
    });
    console.log(`[PDF] Generated ${path.relative(ROOT, pdfPath)}`);
  }
  await pdfPage.close();
} catch (err) {
  console.error('[render_submission_assets] ERROR:', err);
  process.exitCode = 1;
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  process.exit(process.exitCode || 0);
}

