export interface PdfLineSpec {
  text: string;
  x?: number;
  y?: number;
  size?: number;
  bold?: boolean;
}

const COMPANY_NAME = 'SHREE KRISHNA TRANSPORT NETWORK';
const COMPANY_ADDRESS = '1D, Lalita Colony, Nahari Ka Naka, Shastri Nagar, Jaipur, RJ 302016';
const COMPANY_CONTACT = 'Helpline: +91 97848 00833 | GSTIN: 08KEYPK3684A1ZV | SAC: 996511';

function toPdfAscii(input: unknown): string {
  return String(input ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/–|—/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .slice(0, 110);
}

/**
 * Generates a compliant single-page PDF 1.4 binary buffer using built-in Type1 Helvetica fonts.
 * Works reliably in serverless environments with zero native binary/font file dependencies.
 */
export function buildSimplePdfBuffer(lines: PdfLineSpec[]): Buffer {
  const ops: string[] = [];
  let cursorY = 780;

  for (const line of lines) {
    const x = line.x ?? 45;
    const y = line.y ?? cursorY;
    const size = line.size ?? 10;
    const font = line.bold ? '/F2' : '/F1';
    ops.push(`BT ${font} ${size} Tf ${x} ${y} Td (${toPdfAscii(line.text)}) Tj ET`);
    if (line.y === undefined) {
      cursorY -= size + 6;
    }
  }

  const streamContent = ops.join('\n');
  const streamByteLen = Buffer.byteLength(streamContent, 'utf8');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let byteOffset = Buffer.byteLength(chunks[0], 'utf8');

  for (const obj of objects) {
    offsets.push(byteOffset);
    chunks.push(obj);
    byteOffset += Buffer.byteLength(obj, 'utf8');
  }

  const xrefOffset = byteOffset;
  chunks.push(`xref\n0 ${objects.length + 1}\n`);
  chunks.push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return Buffer.from(chunks.join(''), 'utf8');
}

export function generateGstInvoicePdf(params: {
  booking: Record<string, unknown>;
  invoice: Record<string, unknown>;
}): Buffer {
  const { booking, invoice } = params;
  const taxable = Number(invoice.taxable_amount_inr || 0);
  const cgst = Number(invoice.cgst_inr || 0);
  const sgst = Number(invoice.sgst_inr || 0);
  const igst = Number(invoice.igst_inr || 0);
  const total = Number(invoice.total_inr || 0);
  const paid = Number(booking.advance_paid_inr || 0);
  const balance = Math.max(0, total - paid);
  const gstMode = String(invoice.gst_mode || 'rcm_5');

  return buildSimplePdfBuffer([
    { text: COMPANY_NAME, size: 15, bold: true },
    { text: COMPANY_ADDRESS, size: 9 },
    { text: COMPANY_CONTACT, size: 9 },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    { text: 'FREIGHT TAX INVOICE (GOODS TRANSPORT AGENCY)', size: 12, bold: true },
    { text: `Invoice No: ${String(invoice.invoice_number || '')}    Issued: ${new Date(String(invoice.issued_at || Date.now())).toLocaleDateString('en-IN')}`, size: 10, bold: true },
    { text: `Booking Ref: ${String(booking.reference_id || '')}    LR/Bilty No: ${String(booking.lr_number || 'N/A')}`, size: 10 },
    { text: ' ', size: 8 },
    { text: `Bill To: ${String(booking.company_name || booking.customer_name || '')}`, size: 10, bold: true },
    { text: `Customer Phone: ${String(booking.phone || '')}    Customer GSTIN: ${String(invoice.customer_gstin || booking.gst_number || 'Unregistered')}`, size: 10 },
    { text: `Corridor: ${String(booking.pickup_location || '')} -> ${String(booking.drop_location || '')}`, size: 10 },
    { text: `Truck / Vehicle: ${String(booking.truck_type || 'Standard')} (${String(booking.assigned_vehicle_number || 'Assigned')})`, size: 10 },
    { text: `Goods: ${String(booking.goods_type || 'Commercial Goods')} | Weight: ${String(booking.weight || 'Standard')} | E-Way Bill: ${String(booking.eway_bill_number || 'N/A')}`, size: 10 },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    { text: 'FREIGHT & TAX BREAKDOWN (SAC 996511)', size: 11, bold: true },
    { text: `Taxable Freight Value: INR ${taxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, size: 10 },
    { text: `CGST: INR ${cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}    SGST: INR ${sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}    IGST: INR ${igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, size: 10 },
    { text: `Total Invoice Amount: INR ${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, size: 11, bold: true },
    { text: `Advance / Received: INR ${paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, size: 10 },
    { text: `Balance Payable: INR ${balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, size: 11, bold: true },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    {
      text:
        gstMode === 'rcm_5'
          ? 'Note: 5% GST payable by recipient under Reverse Charge Mechanism (RCM).'
          : gstMode === 'fcm_12'
            ? 'Note: 12% GST charged under Forward Charge (Full ITC eligible).'
            : 'Note: Subject to Jaipur, Rajasthan jurisdiction.',
      size: 9,
    },
    { text: 'This is a computer-generated freight document.', size: 8 },
  ]);
}

export function generateLorryReceiptPdf(booking: Record<string, unknown>): Buffer {
  const lrNo = String(booking.lr_number || `LR-${booking.reference_id || ''}`);
  return buildSimplePdfBuffer([
    { text: COMPANY_NAME, size: 15, bold: true },
    { text: COMPANY_ADDRESS, size: 9 },
    { text: COMPANY_CONTACT, size: 9 },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    { text: 'CONSIGNMENT NOTE / LORRY RECEIPT (LR / BILTY)', size: 12, bold: true },
    { text: `LR No: ${lrNo}    Booking Ref: ${String(booking.reference_id || '')}`, size: 10, bold: true },
    { text: `Date: ${new Date(String(booking.created_at || Date.now())).toLocaleDateString('en-IN')}`, size: 10 },
    { text: ' ', size: 8 },
    { text: `Consignor: ${String(booking.company_name || booking.customer_name || '')} (${String(booking.phone || '')})`, size: 10, bold: true },
    { text: `Origin (Pickup): ${String(booking.pickup_location || '')}`, size: 10 },
    { text: `Destination (Drop): ${String(booking.drop_location || '')}`, size: 10 },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    { text: `Assigned Vehicle No: ${String(booking.assigned_vehicle_number || 'To Be Assigned')}`, size: 10, bold: true },
    { text: `Assigned Driver: ${String(booking.assigned_driver_name || 'Dispatch Assigned')} (${String(booking.assigned_driver_phone || 'N/A')})`, size: 10 },
    { text: `Goods Description: ${String(booking.goods_type || 'Commercial Goods')}`, size: 10 },
    { text: `Weight / Load Mode: ${String(booking.weight || 'Standard')} (${String(booking.truck_type || 'FTL')})`, size: 10 },
    { text: `E-Way Bill Number: ${String(booking.eway_bill_number || 'As Attached')}`, size: 10 },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
    { text: 'Consignor Signature                Driver Signature                Authorized Signatory', size: 9, bold: true },
  ]);
}

