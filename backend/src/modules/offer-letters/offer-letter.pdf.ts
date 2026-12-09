import type PDFDocumentType from 'pdfkit'
import fs from 'node:fs'
import path from 'node:path'

const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<any>

let cachedPdfDocument: typeof PDFDocumentType | null = null

async function loadPdfDocumentClass(): Promise<typeof PDFDocumentType> {
  if (cachedPdfDocument) return cachedPdfDocument

  const standaloneCandidates = [
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../vendor/pdfkit.standalone.js') : '',
    path.resolve(process.cwd(), 'dist/vendor/pdfkit.standalone.js'),
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../node_modules/pdfkit/js/pdfkit.standalone.js') : '',
    path.resolve(process.cwd(), 'node_modules/pdfkit/js/pdfkit.standalone.js'),
    path.resolve(process.cwd(), 'backend/node_modules/pdfkit/js/pdfkit.standalone.js'),
  ].filter(Boolean)

  for (const candidate of standaloneCandidates) {
    try {
      if (fs.existsSync(candidate)) {
        const mod = require(candidate)
        const PDFDocument = mod?.default ?? mod
        if (typeof PDFDocument === 'function') {
          cachedPdfDocument = PDFDocument
          return PDFDocument
        }
      }
    } catch {
      // Fall through to next candidate
    }
  }

  try {
    const pdfkitMod = require('pdfkit')
    const PDFDocument = pdfkitMod.default ?? pdfkitMod
    const registerStdFonts = pdfkitMod.registerStdFonts ?? PDFDocument?.registerStdFonts
    if (typeof registerStdFonts === 'function') {
      const helvetica = require('pdfkit/standard-fonts/Helvetica')
      const helveticaBold = require('pdfkit/standard-fonts/HelveticaBold')
      const helveticaOblique = require('pdfkit/standard-fonts/HelveticaOblique')
      registerStdFonts(
        helvetica.default ?? helvetica,
        helveticaBold.default ?? helveticaBold,
        helveticaOblique.default ?? helveticaOblique,
      )
    }
    cachedPdfDocument = PDFDocument
    return PDFDocument
  } catch (err: any) {
    if (err?.code !== 'ERR_REQUIRE_ESM') {
      throw err
    }
  }

  const mod = await dynamicImport('pdfkit')
  const PDFDocument = mod.default ?? (mod as unknown as typeof PDFDocumentType)
  const registerStdFonts = mod.registerStdFonts ?? (PDFDocument as any)?.registerStdFonts
  if (typeof registerStdFonts === 'function') {
    const [helvetica, helveticaBold, helveticaOblique] = await Promise.all([
      dynamicImport('pdfkit/standard-fonts/Helvetica'),
      dynamicImport('pdfkit/standard-fonts/HelveticaBold'),
      dynamicImport('pdfkit/standard-fonts/HelveticaOblique'),
    ])
    registerStdFonts(
      helvetica.default ?? helvetica,
      helveticaBold.default ?? helveticaBold,
      helveticaOblique.default ?? helveticaOblique,
    )
  }
  cachedPdfDocument = PDFDocument
  return PDFDocument
}

const EMPLOYMENT_WORK_TYPE_LABELS: Record<string, string> = {
  ON_SITE: 'On Site',
  WORK_FROM_HOME: 'Work From Home',
  REMOTE: 'Remote',
}

export interface OfferLetterPdfClause {
  id?: number | string
  title?: string
  content?: string
  bullets?: string[]
  enabled?: boolean
}

export interface OfferLetterPdfInput {
  id: number | string
  referenceNumber: string
  letterType: string
  issueDate?: string | null
  joiningDate?: string | null
  duration?: string | null
  candidateName?: string | null
  designation?: string | null
  employmentType?: string | null
  reportingManager?: string | null
  workingHours?: string | null
  salaryPeriod?: string | null
  salaryAmount?: number | null
  incentiveNote?: string | null
  companyName?: string | null
  companyAddressLine1?: string | null
  companyAddressLine2?: string | null
  companyEmail?: string | null
  companyPhone1?: string | null
  companyPhone2?: string | null
  companyWebsite?: string | null
  registrationNumber?: string | null
  companyLogo?: string | null
  showIsoBadge?: boolean
  employeeSubIntro?: string | null
  termsHeading?: string | null
  clauses?: OfferLetterPdfClause[]
  stipendSectionTitle?: string | null
  stipendClauses?: string[]
  acceptanceNote?: string | null
  closingSalutation?: string | null
  closingDepartment?: string | null
  signatoryName?: string | null
  signatoryDesignation?: string | null
  signatureDataUrl?: string | null
}

function formatOfferDateNumeric(dateStr?: string | null): string {
  if (!dateStr) return 'DD-MM-YYYY'
  const clean = dateStr.slice(0, 10)
  const parts = clean.split('-')
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`
  }
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return dateStr
  const dd = String(parsed.getDate()).padStart(2, '0')
  const mm = String(parsed.getMonth() + 1).padStart(2, '0')
  const yyyy = parsed.getFullYear()
  return `${dd}-${mm}-${yyyy}`
}

function sanitizePdfText(text: string): string {
  return text
    .replaceAll('\u20B9', 'Rs. ')
    .replace(/\r\n/g, '\n')
}

function interpolateOfferText(template: string, letter: OfferLetterPdfInput): string {
  const designation = (letter.designation || '').trim() || '[Designation]'
  const reportingManager = (letter.reportingManager || '').trim() || '[Reporting Manager]'
  const joiningDate = formatOfferDateNumeric(letter.joiningDate)
  const duration = (letter.duration || '').trim() || '[Duration]'
  const employmentType =
    EMPLOYMENT_WORK_TYPE_LABELS[letter.employmentType || 'ON_SITE'] || 'On Site'
  const salaryRaw = String(Math.round(Number(letter.salaryAmount) || 0))
  const workingHours =
    (letter.workingHours || '').trim() || '10:00 AM to 6:30 PM, Monday to Friday'
  const incentive = (letter.incentiveNote || '').trim()
  const incentiveSuffix = incentive ? `, ${incentive}` : ''

  return sanitizePdfText(
    template
      .replaceAll('{{candidateName}}', (letter.candidateName || '').trim() || '[Candidate]')
      .replaceAll('{{designation}}', designation)
      .replaceAll('{{reportingManager}}', reportingManager)
      .replaceAll('{{joiningDate}}', joiningDate)
      .replaceAll('{{duration}}', duration)
      .replaceAll('{{employmentType}}', employmentType)
      .replaceAll('{{salaryRaw}}', salaryRaw)
      .replaceAll('{{workingHours}}', workingHours)
      .replaceAll('{{incentiveSuffix}}', incentiveSuffix),
  )
}

function resolveAssetBuffer(filename: string): Buffer | null {
  const candidates = [
    path.resolve(process.cwd(), 'assets', filename),
    path.resolve(process.cwd(), 'backend/assets', filename),
    path.resolve(process.cwd(), '../dashboard/public/logo', filename),
    path.resolve(process.cwd(), 'dashboard/public/logo', filename),
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../../dashboard/public/logo', filename) : '',
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate)
      }
    } catch {
      // continue checking next path
    }
  }
  return null
}

async function resolveImageBuffer(source?: string | null, fallbackAsset?: string): Promise<Buffer | null> {
  try {
    if (source && typeof source === 'string' && source.trim()) {
      const trimmed = source.trim()

      if (trimmed.startsWith('data:image/')) {
        const base64Idx = trimmed.indexOf('base64,')
        if (base64Idx !== -1) {
          return Buffer.from(trimmed.slice(base64Idx + 7), 'base64')
        }
      }

      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        const res = await fetch(trimmed)
        if (res.ok) {
          return Buffer.from(await res.arrayBuffer())
        }
      }

      if (trimmed.startsWith('/logo/')) {
        const buf = resolveAssetBuffer(path.basename(trimmed))
        if (buf) return buf
      }

      if (trimmed.startsWith('/uploads/')) {
        const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
        const resolved = path.resolve(baseRoot, trimmed.replace(/^\/+/, ''))
        if (fs.existsSync(resolved)) {
          return fs.readFileSync(resolved)
        }
      }

      if (fs.existsSync(trimmed)) {
        return fs.readFileSync(trimmed)
      }
    }
  } catch {
    // ignore and fall back
  }

  return fallbackAsset ? resolveAssetBuffer(fallbackAsset) : null
}

function drawWingWatermark(
  doc: PDFKit.PDFDocument,
  centerX: number,
  centerY: number,
  size: number,
  color: string,
  opacity: number,
) {
  const scale = size / 100
  const ox = centerX - size / 2
  const oy = centerY - size / 2

  doc.save()
  doc.translate(ox, oy)
  doc.scale(scale)
  doc.fillColor(color).fillOpacity(opacity)
  doc
    .path('M22 14C20 27 25 40 36 48C29 37 28 24 31 13C27 20 25 26 22 14Z')
    .fill()
  doc
    .path('M35 16C34 31 40 43 49 51C42 38 41 26 44 17C40 23 38 27 35 16Z')
    .fill()
  doc
    .path(
      'M84 13C66 28 53 45 48 64C45 73 46 82 49 88C54 78 60 66 71 57C64 60 58 63 55 66C59 53 68 41 81 30C74 34 68 38 64 42C70 30 78 21 84 13Z',
    )
    .fill()
  doc
    .path('M16 40C20 53 28 63 39 70C35 61 31 53 29 44C25 48 21 46 16 40Z')
    .fill()
  doc.restore()
}

type TextRun = { text: string; bold?: boolean }

function renderMixedRuns(
  doc: PDFKit.PDFDocument,
  runs: TextRun[],
  x: number,
  y: number,
  width: number,
  fontSize = 10,
  lineGap = 3,
): number {
  doc.fontSize(fontSize).fillColor('#0f172a')
  const nonEmpty = runs.filter((r) => r.text.length > 0)
  if (nonEmpty.length === 0) return y

  nonEmpty.forEach((run, index) => {
    const isFirst = index === 0
    const isLast = index === nonEmpty.length - 1
    doc.font(run.bold ? 'Helvetica-Bold' : 'Helvetica')
    if (isFirst) {
      doc.text(run.text, x, y, {
        width,
        lineGap,
        continued: !isLast,
      })
    } else {
      doc.text(run.text, {
        width,
        lineGap,
        continued: !isLast,
      })
    }
  })

  return doc.y
}

function measureRunsHeight(
  doc: PDFKit.PDFDocument,
  runs: TextRun[],
  width: number,
  fontSize = 10,
  lineGap = 3,
): number {
  const combined = runs.map((r) => r.text).join('')
  doc.font('Helvetica-Bold').fontSize(fontSize)
  return doc.heightOfString(combined, { width, lineGap })
}

export function buildOfferLetterFilename(letter: Pick<OfferLetterPdfInput, 'referenceNumber' | 'candidateName'>): string {
  const ref = (letter.referenceNumber || 'Offer-Letter')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const candidate = (letter.candidateName || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const suffix = candidate ? `-${candidate}` : ''
  return `Offer-Letter-${ref}${suffix}.pdf`.replace(/-+/g, '-')
}

export async function generateOfferLetterPdfBuffer(
  letter: OfferLetterPdfInput,
): Promise<{ buffer: Buffer; filename: string }> {
  const PDFDocument = await loadPdfDocumentClass()
  const [logoBuffer, isoBadgeBuffer, signatureBuffer] = await Promise.all([
    resolveImageBuffer(letter.companyLogo, 'vis-logo.png'),
    letter.showIsoBadge !== false ? resolveAssetBuffer('msme-iso-badge.png') : Promise.resolve(null),
    resolveImageBuffer(letter.signatureDataUrl),
  ])

  const pageWidth = 595.28
  const pageHeight = 841.89
  const stripeWidth = 18
  const leftX = 44
  const rightX = pageWidth - 36
  const contentWidth = rightX - leftX
  const footerHeight = 96
  const contentBottom = pageHeight - footerHeight - 16

  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: {
      Title: `${letter.referenceNumber || 'Offer Letter'} - ${letter.candidateName || ''}`.trim(),
      Author: letter.companyName || 'Vibrantick Infotech Solutions',
    },
  })

  const chunks: Buffer[] = []
  const bufferPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  const drawPageChrome = () => {
    // Left navy vertical stripe
    doc.save()
    doc.rect(0, 0, stripeWidth, pageHeight).fill('#13385a')
    doc.restore()

    // Subtle center wing watermark
    drawWingWatermark(doc, pageWidth / 2 + 8, pageHeight / 2 - 10, 220, '#13385a', 0.045)

    // Footer background accents + contact details
    const footerTop = pageHeight - footerHeight
    doc.save()
    // Bottom-left curved-style steel blue block
    doc.roundedRect(0, footerTop + 22, 86, footerHeight - 22, 18).fill('#3d70a4')
    doc.rect(0, footerTop + 22, 18, footerHeight - 22).fill('#13385a')
    doc.rect(0, pageHeight - 22, 86, 22).fill('#3d70a4')
    doc.rect(0, pageHeight - 22, 18, 22).fill('#13385a')
    drawWingWatermark(doc, 52, footerTop + 60, 38, '#ffffff', 0.95)

    // Bottom-right dark navy corner accent
    doc.roundedRect(pageWidth - 26, footerTop + 10, 26, footerHeight - 10, 14).fill('#0b243b')
    doc.rect(pageWidth - 26, pageHeight - 20, 26, 20).fill('#0b243b')
    doc.rect(pageWidth - 12, footerTop + 10, 12, footerHeight - 10).fill('#0b243b')
    doc.restore()

    // Bottom-center website
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#1e293b')
      .text(sanitizePdfText(letter.companyWebsite || 'www.vibrantick.com'), 135, pageHeight - 28, {
        width: 190,
        align: 'center',
        lineBreak: false,
      })

    // Bottom-right contact lines
    const contactX = 365
    const contactWidth = pageWidth - contactX - 34
    const phone1 = sanitizePdfText(letter.companyPhone1 || '+91 98704-43528')
    const phone2 = sanitizePdfText(letter.companyPhone2 || '+91 93045-73965')
    const email = sanitizePdfText(letter.companyEmail || 'info@vibrantick.com')
    const addr1 = sanitizePdfText(letter.companyAddressLine1 || '36, D-185, Sector 74')
    const addr2 = sanitizePdfText(letter.companyAddressLine2 || 'Phase 8B, Mohali (Pb.)')

    const rows = [
      { y: footerTop + 14, text: phone1, badge: 'P' },
      { y: footerTop + 29, text: phone2, badge: 'P' },
      { y: footerTop + 44, text: email, badge: '@' },
      { y: footerTop + 59, text: `${addr1}, ${addr2}`, badge: 'A' },
    ]
    for (const row of rows) {
      doc.save()
      doc.roundedRect(contactX, row.y, 11, 11, 2).fill('#0f2942')
      doc
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .fillColor('#ffffff')
        .text(row.badge, contactX, row.y + 2, { width: 11, align: 'center', lineBreak: false })
      doc.restore()

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#1e293b')
        .text(row.text, contactX + 16, row.y + 1, {
          width: contactWidth,
          lineBreak: true,
        })
    }
  }

  let cursorY = 30
  drawPageChrome()

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > contentBottom) {
      doc.addPage({ size: 'A4', margin: 0 })
      drawPageChrome()
      cursorY = 38
    }
  }

  // Page 1 Header: Company Logo (Left) + ISO Badge (Right)
  const headerTop = cursorY
  let headerBottom = headerTop + 48

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, leftX, headerTop, { fit: [185, 54] })
      headerBottom = Math.max(headerBottom, headerTop + 56)
    } catch {
      doc
        .font('Helvetica-Bold')
        .fontSize(15)
        .fillColor('#13385a')
        .text(sanitizePdfText(letter.companyName || 'Vibrantick Infotech Solutions'), leftX, headerTop + 10)
    }
  } else {
    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor('#13385a')
      .text(sanitizePdfText(letter.companyName || 'Vibrantick Infotech Solutions'), leftX, headerTop + 10)
  }

  if (letter.showIsoBadge !== false) {
    const boxW = 165
    const boxX = rightX - boxW
    const boxY = headerTop
    const boxH = isoBadgeBuffer ? 66 : 42

    doc.save()
    doc.roundedRect(boxX, boxY, boxW, boxH, 4).lineWidth(1).stroke('#1d6fb8')
    if (isoBadgeBuffer) {
      try {
        doc.image(isoBadgeBuffer, boxX + 8, boxY + 6, { fit: [boxW - 16, 26], align: 'center' })
      } catch {
        // ignore badge image errors
      }
    }
    const lineY = isoBadgeBuffer ? boxY + 36 : boxY + 8
    if (isoBadgeBuffer) {
      doc
        .moveTo(boxX + 8, lineY)
        .lineTo(boxX + boxW - 8, lineY)
        .lineWidth(0.5)
        .stroke('#93c5fd')
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor('#475569')
      .text('REGISTRATION NO.', boxX + 8, lineY + 4, { width: boxW - 16, lineBreak: false })
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#13385a')
      .text(sanitizePdfText(letter.registrationNumber || 'PB-10-0061345'), boxX + 8, lineY + 13, {
        width: boxW - 16,
        lineBreak: false,
      })
    doc.restore()
    headerBottom = Math.max(headerBottom, boxY + boxH + 6)
  }

  cursorY = headerBottom + 14

  // Ref No & Date row
  const refNo = sanitizePdfText((letter.referenceNumber || '').trim() || 'VIS/HR/001')
  const issueDate = formatOfferDateNumeric(letter.issueDate)
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a')
  doc.text(`Ref No. - ${refNo}`, leftX, cursorY, { width: contentWidth / 2, continued: false })
  const refBottom = doc.y
  doc.text(`Date - ${issueDate}`, leftX, cursorY, { width: contentWidth, align: 'right' })
  cursorY = Math.max(refBottom, doc.y) + 12

  // Greeting
  const candidate = sanitizePdfText((letter.candidateName || '').trim() || '[Candidate Name]')
  const designation = sanitizePdfText((letter.designation || '').trim() || '[Designation]')
  const reportingManager = sanitizePdfText((letter.reportingManager || '').trim() || '[Reporting Manager]')
  const duration = sanitizePdfText((letter.duration || '').trim() || '[Duration]')
  const companyName = sanitizePdfText((letter.companyName || '').trim() || 'Vibrantick Infotech Solutions')
  const employmentType =
    EMPLOYMENT_WORK_TYPE_LABELS[letter.employmentType || 'ON_SITE'] || 'On Site'
  const joiningDate = formatOfferDateNumeric(letter.joiningDate)
  const salaryRaw = String(Math.round(Number(letter.salaryAmount) || 0))

  const letterType = (letter.letterType || 'EMPLOYEE').toUpperCase()
  const isIntern = letterType === 'INTERN'
  const isPromotion = letterType === 'PROMOTION'
  const isRevision = letterType === 'SALARY_REVISION'
  const isOfferLetter = letterType === 'EMPLOYEE' || isIntern

  cursorY = renderMixedRuns(
    doc,
    [{ text: 'Dear ' }, { text: candidate, bold: true }, { text: ',' }],
    leftX,
    cursorY,
    contentWidth,
    10,
    3,
  ) + 10

  // Opening paragraph
  const openingRuns: TextRun[] = isOfferLetter
    ? [
        { text: 'We are pleased to inform you that you have been appointed to the position of ' },
        { text: designation, bold: true },
        {
          text: ` at ${companyName}. We are delighted to extend this offer to you based on the terms and conditions outlined below:`,
        },
      ]
    : isPromotion
      ? [
          {
            text: `We are pleased to inform you that, in recognition of your dedication and performance at ${companyName}, you have been promoted to the position of `,
          },
          { text: designation, bold: true },
          { text: ' with effect from ' },
          { text: joiningDate, bold: true },
          { text: '.' },
        ]
      : [
          {
            text: `In appreciation of your continued contribution and performance at ${companyName}, we are pleased to inform you of your salary revision effective `,
          },
          { text: joiningDate, bold: true },
          { text: '.' },
        ]

  ensureSpace(measureRunsHeight(doc, openingRuns, contentWidth) + 10)
  cursorY = renderMixedRuns(doc, openingRuns, leftX, cursorY, contentWidth) + 10

  // Core numbered items 1-4
  const coreItems: TextRun[][] = [
    [{ text: '1. Designation: ', bold: true }, { text: designation }],
    [
      { text: isPromotion || isRevision ? '2. Effective Date: ' : '2. Date of Joining: ', bold: true },
      { text: joiningDate },
    ],
    [
      { text: '3. Place of posting and assignment: ', bold: true },
      { text: 'You will be working as ' },
      { text: designation, bold: true },
      { text: ` for ${companyName}. Your employment type will be ` },
      { text: employmentType, bold: true },
      { text: '.' },
    ],
    [
      {
        text: isPromotion || isRevision ? '4. Revised Compensation: ' : '4. Compensation: ',
        bold: true,
      },
      { text: `Rs. ${salaryRaw}${letter.salaryPeriod === 'ANNUAL' ? ' per annum' : ''}` },
    ],
  ]

  for (const itemRuns of coreItems) {
    ensureSpace(measureRunsHeight(doc, itemRuns, contentWidth) + 7)
    cursorY = renderMixedRuns(doc, itemRuns, leftX, cursorY, contentWidth) + 7
  }
  cursorY += 4

  const enabledClauses = (letter.clauses ?? []).filter(
    (c) =>
      c.enabled &&
      ((c.title && c.title.trim()) ||
        (c.content && c.content.trim()) ||
        (c.bullets && c.bullets.length > 0)),
  )

  const renderBullet = (runs: TextRun[]) => {
    const bulletX = leftX + 12
    const textX = leftX + 24
    const bulletW = rightX - textX
    const h = measureRunsHeight(doc, runs, bulletW)
    ensureSpace(h + 7)
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('•', bulletX, cursorY)
    cursorY = renderMixedRuns(doc, runs, textX, cursorY, bulletW) + 7
  }

  if (isIntern) {
    if (letter.termsHeading) {
      const heading = interpolateOfferText(letter.termsHeading, letter)
      ensureSpace(measureRunsHeight(doc, [{ text: heading }], contentWidth) + 8)
      cursorY = renderMixedRuns(doc, [{ text: heading }], leftX, cursorY, contentWidth) + 8
    }

    enabledClauses.forEach((clause, index) => {
      const content = clause.content || ''
      if (
        clause.id === 'intern-1' ||
        (index === 0 && content.includes('{{reportingManager}}'))
      ) {
        renderBullet([
          { text: 'You are being hired as a ' },
          { text: designation, bold: true },
          { text: ' and ' },
          { text: reportingManager, bold: true },
          {
            text: ' will be your Reporting Manager during the internship. You will be responsible for completing tasks and responsibilities assigned by your mentor.',
          },
        ])
        return
      }
      if (
        clause.id === 'intern-2' ||
        (index === 1 && content.includes('{{duration}}'))
      ) {
        renderBullet([
          { text: 'Your internship will commence on ' },
          { text: joiningDate, bold: true },
          { text: ' and will be for a duration of ' },
          { text: duration, bold: true },
          {
            text: '. During this period, you are expected to devote your time and efforts solely to work. You must inform your mentor in advance about any forthcoming events so that work can be planned accordingly. This internship will be ',
          },
          { text: employmentType, bold: true },
          {
            text: ', and regular catch-up meetings will be scheduled with your mentor to discuss work progress and overall experience.',
          },
        ])
        return
      }
      renderBullet([{ text: interpolateOfferText(content, letter) }])
    })

    const stipendClauses = Array.isArray(letter.stipendClauses) ? letter.stipendClauses : []
    if (stipendClauses.length > 0) {
      const title = sanitizePdfText(letter.stipendSectionTitle || 'Internship Stipend Clause:')
      ensureSpace(measureRunsHeight(doc, [{ text: title, bold: true }], contentWidth) + 12)
      cursorY += 4
      cursorY = renderMixedRuns(doc, [{ text: title, bold: true }], leftX, cursorY, contentWidth) + 6
      for (const item of stipendClauses) {
        renderBullet([{ text: interpolateOfferText(item, letter) }])
      }
    }

    const closingSalutation = sanitizePdfText(letter.closingSalutation || 'Sincerely,')
    const acceptance = letter.acceptanceNote ? interpolateOfferText(letter.acceptanceNote, letter) : ''
    const closingHeight =
      measureRunsHeight(doc, [{ text: closingSalutation, bold: true }], contentWidth) +
      measureRunsHeight(doc, [{ text: companyName, bold: true }], contentWidth) +
      (acceptance ? measureRunsHeight(doc, [{ text: acceptance }], contentWidth) : 0) +
      24
    ensureSpace(closingHeight)
    cursorY += 4
    cursorY = renderMixedRuns(doc, [{ text: closingSalutation, bold: true }], leftX, cursorY, contentWidth) + 6
    cursorY = renderMixedRuns(doc, [{ text: companyName, bold: true }], leftX, cursorY, contentWidth) + 8
    if (acceptance) {
      cursorY = renderMixedRuns(doc, [{ text: acceptance }], leftX, cursorY, contentWidth) + 8
    }
  } else {
    if (letterType === 'EMPLOYEE' && letter.employeeSubIntro) {
      const subIntro = interpolateOfferText(letter.employeeSubIntro, letter)
      ensureSpace(measureRunsHeight(doc, [{ text: subIntro }], contentWidth) + 8)
      cursorY = renderMixedRuns(doc, [{ text: subIntro }], leftX, cursorY, contentWidth) + 8
    }

    if (letter.termsHeading) {
      const termsHeading = interpolateOfferText(letter.termsHeading, letter)
      ensureSpace(measureRunsHeight(doc, [{ text: termsHeading, bold: true }], contentWidth) + 8)
      cursorY = renderMixedRuns(doc, [{ text: termsHeading, bold: true }], leftX, cursorY, contentWidth) + 8
    }

    for (const clause of enabledClauses) {
      const titleText = clause.title ? sanitizePdfText(clause.title) : ''
      const contentText = clause.content ? interpolateOfferText(clause.content, letter) : ''
      const bullets = Array.isArray(clause.bullets) ? clause.bullets : []

      const firstBlockH =
        (titleText ? measureRunsHeight(doc, [{ text: titleText, bold: true }], contentWidth) + 4 : 0) +
        (contentText ? measureRunsHeight(doc, [{ text: contentText }], contentWidth) + 6 : 0)
      ensureSpace(Math.min(firstBlockH + 10, 140))

      if (titleText) {
        cursorY = renderMixedRuns(doc, [{ text: titleText, bold: true }], leftX, cursorY, contentWidth) + 3
      }
      if (contentText) {
        ensureSpace(measureRunsHeight(doc, [{ text: contentText }], contentWidth) + 6)
        cursorY = renderMixedRuns(doc, [{ text: contentText }], leftX, cursorY, contentWidth) + 6
      }
      for (const b of bullets) {
        renderBullet([{ text: interpolateOfferText(b, letter) }])
      }
      cursorY += 3
    }

    const acceptance = letter.acceptanceNote ? interpolateOfferText(letter.acceptanceNote, letter) : ''
    const closingSal = letter.closingSalutation ? interpolateOfferText(letter.closingSalutation, letter) : ''
    const closingDept = letter.closingDepartment ? interpolateOfferText(letter.closingDepartment, letter) : ''

    const closingHeight =
      (acceptance ? measureRunsHeight(doc, [{ text: acceptance }], contentWidth) + 8 : 0) +
      (closingSal ? measureRunsHeight(doc, [{ text: closingSal }], contentWidth) + 8 : 0) +
      (closingDept ? measureRunsHeight(doc, [{ text: closingDept }], contentWidth) + 6 : 0) +
      measureRunsHeight(doc, [{ text: companyName, bold: true }], contentWidth) +
      16
    ensureSpace(closingHeight)
    cursorY += 4
    if (acceptance) {
      cursorY = renderMixedRuns(doc, [{ text: acceptance }], leftX, cursorY, contentWidth) + 8
    }
    if (closingSal) {
      cursorY = renderMixedRuns(doc, [{ text: closingSal }], leftX, cursorY, contentWidth) + 8
    }
    if (closingDept) {
      cursorY = renderMixedRuns(doc, [{ text: closingDept }], leftX, cursorY, contentWidth) + 6
    }
    cursorY = renderMixedRuns(doc, [{ text: companyName, bold: true }], leftX, cursorY, contentWidth) + 10
  }

  // Signature block
  ensureSpace(88)
  cursorY += 6
  if (signatureBuffer) {
    try {
      doc.image(signatureBuffer, leftX, cursorY, { fit: [155, 52] })
      cursorY += 56
      if (letter.signatoryName && letter.signatoryName !== 'Auth. Signatory') {
        const sigLabel = letter.signatoryDesignation
          ? `${letter.signatoryName} — ${letter.signatoryDesignation}`
          : letter.signatoryName
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor('#13385a')
          .text(sanitizePdfText(sigLabel), leftX, cursorY, { width: 240 })
      }
    } catch {
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#1d4e89')
        .text(`For ${companyName}`, leftX, cursorY)
        .font('Helvetica')
        .text(sanitizePdfText(letter.signatoryDesignation || 'Auth. Signatory'), leftX, cursorY + 28)
    }
  } else {
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#1d4e89')
      .text(`For ${companyName}`, leftX, cursorY)
    doc
      .font('Helvetica-Oblique')
      .fontSize(9)
      .fillColor('#94a3b8')
      .text('[Authorized Signatory]', leftX, cursorY + 14)
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#1d4e89')
      .text(sanitizePdfText(letter.signatoryDesignation || 'Auth. Signatory'), leftX, cursorY + 30)
  }

  doc.end()
  const buffer = await bufferPromise
  return {
    buffer,
    filename: buildOfferLetterFilename(letter),
  }
}
