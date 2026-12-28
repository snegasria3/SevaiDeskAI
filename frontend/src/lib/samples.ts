import { encode, makeCanvas, toBlob } from "./image";

/**
 * Invented people and papers for practice. Every page is stamped as a sample, uses no
 * government mark, and carries no number that looks real.
 */
interface Paper {
  file: string;
  title: string;
  lines: string[];
}

const PAPERS: Paper[] = [
  {
    file: "sample-address-proof.pdf",
    title: "Practice address proof",
    lines: [
      "Name: Meena Ravi",
      "Father's name: Ravi Kumar",
      "Date of birth: 12/04/1998",
      "Address: 4 Example Street, Sample Nagar, Salem",
      "Reference: TEST-001",
    ],
  },
  {
    file: "sample-pan-family-head.pdf",
    title: "Practice PAN copy, family head",
    lines: [
      "Name: Ravi Kumar",
      "Date of birth: 05/06/1970",
      "Reference: TEST-002",
    ],
  },
  {
    file: "sample-self-declaration.pdf",
    title: "Practice self-declaration",
    lines: [
      "Name: Meena Ravi",
      "Father's name: Ravi Kumar",
      "Date of birth: 21/04/1998",
      "I state that these practice details are invented.",
      "Reference: TEST-003",
    ],
  },
];

const SALARY: Paper = {
  file: "sample-salary-scan.jpg",
  title: "Practice salary certificate",
  lines: [
    "Name: Ravi Kumar",
    "Employer: Example Textiles (not a real company)",
    "Monthly salary: Rs 18,500",
    "Month: November 2026",
    "Reference: TEST-004",
  ],
};

async function paperPdf(p: Paper): Promise<File> {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([420, 298]);
  page.drawRectangle({
    x: 14,
    y: 14,
    width: 392,
    height: 270,
    borderWidth: 1,
    borderColor: rgb(0.6, 0.6, 0.6),
  });
  page.drawText("SAMPLE - NOT VALID", {
    x: 95,
    y: 70,
    size: 30,
    font: bold,
    color: rgb(0.9, 0.82, 0.78),
    rotate: degrees(20),
  });
  page.drawText(p.title, { x: 30, y: 250, size: 15, font: bold });
  p.lines.forEach((line, i) =>
    page.drawText(line, { x: 30, y: 215 - i * 24, size: 11.5, font }),
  );
  return new File([toBlob(await doc.save(), "application/pdf")], p.file, {
    type: "application/pdf",
  });
}

/** A large phone-like scan, so the size limit really has work to do. */
async function paperScan(p: Paper): Promise<File> {
  const { canvas, ctx } = makeCanvas(2400, 1700);
  ctx.fillStyle = "#cfc8ba";
  ctx.fillRect(0, 0, 2400, 1700);
  ctx.translate(1200, 850);
  ctx.rotate(-0.012);
  ctx.fillStyle = "#fdfcf8";
  ctx.fillRect(-1090, -760, 2180, 1520);
  ctx.fillStyle = "#ecd9d2";
  ctx.font = "700 170px Arial";
  ctx.textAlign = "center";
  ctx.fillText("SAMPLE - NOT VALID", 0, 520);
  ctx.textAlign = "left";
  ctx.fillStyle = "#1d2524";
  ctx.font = "700 84px Arial";
  ctx.fillText(p.title, -980, -580);
  ctx.font = "62px Arial";
  p.lines.forEach((line, i) => ctx.fillText(line, -980, -400 + i * 130));
  ctx.resetTransform();
  const image = ctx.getImageData(0, 0, 2400, 1700);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const noise = (seed % 15) - 7;
    for (let k = 0; k < 3; k++) image.data[i + k] += noise;
  }
  ctx.putImageData(image, 0, 0);
  const blob = await encode(canvas, "image/jpeg", 0.95);
  return new File([blob], p.file, { type: "image/jpeg" });
}

/** A drawn face, not a real person. */
export async function samplePhoto(): Promise<File> {
  const { canvas, ctx } = makeCanvas(1200, 1500);
  const shape = (color: string, draw: () => void) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  shape("#f4f5f4", () => ctx.rect(0, 0, 1200, 1500));
  shape("#231a17", () => ctx.ellipse(600, 600, 300, 370, 0, 0, 7));
  shape("#0f5a57", () => ctx.ellipse(600, 1560, 520, 430, 0, 0, 7));
  shape("#a06a48", () => ctx.rect(505, 900, 190, 260));
  shape("#b57b56", () => ctx.ellipse(600, 690, 235, 300, 0, 0, 7));
  shape("#b57b56", () => ctx.ellipse(362, 700, 34, 62, 0, 0, 7));
  shape("#b57b56", () => ctx.ellipse(838, 700, 34, 62, 0, 0, 7));
  shape("#231a17", () => ctx.ellipse(600, 425, 240, 120, 0, 0, 7));
  for (const x of [510, 690]) {
    shape("#fff", () => ctx.ellipse(x, 670, 42, 22, 0, 0, 7));
    shape("#231a17", () => ctx.arc(x, 670, 18, 0, 7));
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#231a17";
    ctx.beginPath();
    ctx.arc(x, 650, 60, 3.7, 5.7);
    ctx.stroke();
  }
  shape("#8f3f3a", () => ctx.ellipse(600, 855, 72, 20, 0, 0, 7));
  ctx.strokeStyle = "#94603f";
  ctx.beginPath();
  ctx.moveTo(600, 690);
  ctx.lineTo(582, 775);
  ctx.lineTo(618, 778);
  ctx.stroke();
  ctx.fillStyle = "#7b8583";
  ctx.font = "600 34px Arial";
  ctx.fillText("Drawn sample", 40, 1470);
  return new File(
    [await encode(canvas, "image/jpeg", 0.95)],
    "sample-photo.jpg",
    {
      type: "image/jpeg",
    },
  );
}

/** Black ink in the middle of a large white sheet, as a phone picture gives it. */
export async function sampleSignature(): Promise<File> {
  const { canvas, ctx } = makeCanvas(1176, 882);
  ctx.strokeStyle = "#141414";
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  ctx.translate(300, 340);
  ctx.beginPath();
  ctx.moveTo(20, 10);
  ctx.bezierCurveTo(10, 70, 5, 130, 0, 190);
  ctx.moveTo(120, 0);
  ctx.bezierCurveTo(70, 60, 30, 90, 6, 102);
  ctx.bezierCurveTo(60, 110, 100, 170, 150, 180);
  ctx.bezierCurveTo(190, 180, 200, 110, 170, 112);
  ctx.bezierCurveTo(130, 120, 150, 190, 205, 165);
  ctx.bezierCurveTo(225, 80, 235, 100, 240, 170);
  ctx.bezierCurveTo(260, 100, 285, 100, 290, 168);
  ctx.bezierCurveTo(320, 90, 350, 110, 345, 170);
  ctx.bezierCurveTo(390, 150, 430, 90, 560, 60);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(30, 235);
  ctx.quadraticCurveTo(280, 190, 540, 215);
  ctx.stroke();
  return new File(
    [await encode(canvas, "image/jpeg", 0.95)],
    "sample-signature.jpg",
    { type: "image/jpeg" },
  );
}

/** One invented adult with everything a PAN application asks for, for a trial from start to end. */
const TRIAL = [
  "Name: Kavitha Selvam",
  "Father's name: Selvam Mani",
  "Date of birth: 14/06/1999",
];
const TRIAL_ADDRESS = "Address: 7 Example Street, Sample Nagar, Salem";
export async function panTrial() {
  const paper = (file: string, title: string, lines: string[], n: number) =>
    paperPdf({ file, title, lines: [...lines, `Reference: TEST-10${n}`] });
  return {
    files: [
      {
        for: "identity",
        file: await paper(
          "sample-identity-card.pdf",
          "Practice identity card",
          [...TRIAL, TRIAL_ADDRESS],
          1,
        ),
      },
      {
        for: "address",
        file: await paper(
          "sample-electricity-bill.pdf",
          "Practice electricity bill",
          [TRIAL[0], TRIAL_ADDRESS, "Bill month: December 2026"],
          2,
        ),
      },
      {
        for: "dob",
        file: await paper(
          "sample-mark-sheet.pdf",
          "Practice tenth mark sheet",
          TRIAL,
          3,
        ),
      },
      { for: "photo", file: await samplePhoto() },
      { for: "signature", file: await sampleSignature() },
    ],
    details: {
      gender: "Female",
      mother_name: "Rani Selvam",
      mobile: "9000000003",
      email: "kavitha@example.com",
      // Real Aadhaar numbers never start with 0.
      aadhaar: "000011112222",
      house: "7",
      street: "Example Street",
      village: "Sample Nagar",
      taluk: "Salem",
      district: "Salem",
      state: "Tamil Nadu",
      pincode: "636001",
    },
  };
}

export async function samplePack(serviceId: string): Promise<File[]> {
  if (serviceId === "pan-new")
    return (await panTrial()).files.map((f) => f.file);
  if (serviceId === "tnpsc-group4")
    return [await samplePhoto(), await sampleSignature()];
  return [
    await samplePhoto(),
    ...(await Promise.all(PAPERS.map(paperPdf))),
    await paperScan(SALARY),
  ];
}

/** A paper photographed on a wooden table, so the agent has to find, turn and read it. */
async function paperPhoto(
  p: Paper,
  name: string,
  angle: number,
): Promise<File> {
  const { canvas, ctx } = makeCanvas(1500, 2000);
  ctx.fillStyle = "#6f4d30";
  ctx.fillRect(0, 0, 1500, 2000);
  for (let y = 0; y < 2000; y += 9) {
    ctx.fillStyle = y % 27 ? "rgb(40 24 15 / .18)" : "rgb(150 110 60 / .2)";
    ctx.fillRect(0, y + Math.sin(y) * 4, 1500, 4);
  }
  ctx.translate(750, 1000);
  ctx.rotate(angle);
  ctx.shadowColor = "rgb(0 0 0 / .45)";
  ctx.shadowBlur = 34;
  ctx.fillStyle = "#fbfaf6";
  ctx.fillRect(-600, -430, 1200, 860);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#ecd9d2";
  ctx.font = "700 92px Arial";
  ctx.textAlign = "center";
  ctx.fillText("SAMPLE - NOT VALID", 0, 350);
  ctx.textAlign = "left";
  ctx.fillStyle = "#1d2524";
  ctx.font = "700 48px Arial";
  ctx.fillText(p.title, -530, -320);
  ctx.font = "36px Arial";
  p.lines.forEach((line, i) => ctx.fillText(line, -530, -215 + i * 78));
  const blob = await encode(canvas, "image/jpeg", 0.92);
  return new File([blob], name, { type: "image/jpeg" });
}

/** The practice customer. With AI the papers arrive as unnamed phone photos. */
export async function sampleCase(ai: boolean): Promise<File[]> {
  if (!ai) return samplePack("income");
  const turns = [0.12, -0.16, Math.PI / 2 + 0.05, -0.07];
  return [
    await samplePhoto(),
    ...(await Promise.all(
      [...PAPERS, SALARY].map((p, i) =>
        paperPhoto(p, `IMG_204${i + 1}.jpg`, turns[i]),
      ),
    )),
  ];
}
