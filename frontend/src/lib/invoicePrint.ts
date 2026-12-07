import {
  ADDRESS_FULL,
  BUSINESS_NAME,
  CONTACT_EMAIL,
  GSTIN,
  PHONE_DISPLAY,
  SAC_CODE,
} from './constants';

const esc = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export interface PrintableBookingData {
  reference_id: string;
  customer_name: string;
  phone: string;
  company_name?: string | null;
  gst_number?: string | null;
  pickup_location: string;
  drop_location: string;
  goods_type?: string | null;
  weight?: string | null;
  truck_type?: string | null;
  lr_number?: string | null;
  eway_bill_number?: string | null;
  assigned_vehicle_number?: string | null;
  assigned_driver_name?: string | null;
  quoted_amount_inr?: number | null;
  advance_paid_inr?: number | null;
  invoice_number?: string | null;
  created_at: string;
}

export interface PrintableInvoiceData {
  invoice_number: string;
  sac_code?: string;
  taxable_amount_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  total_inr: number;
  gst_mode: string;
  customer_gstin?: string | null;
  issued_at: string;
}

export function openPrintableInvoice(
  booking: PrintableBookingData,
  invoice?: PrintableInvoiceData | null
) {
  const taxable = invoice?.taxable_amount_inr ?? Number(booking.quoted_amount_inr || 0);
  const total = invoice?.total_inr ?? taxable;
  const paid = Number(booking.advance_paid_inr || 0);
  const balance = Math.max(0, total - paid);
  const invNo = invoice?.invoice_number || booking.invoice_number || `PROFORMA-${booking.reference_id}`;
  const mode = invoice?.gst_mode || 'rcm_5';

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>GST Tax Invoice ${esc(invNo)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 28px; font-size: 13px; }
  .box { border: 1px solid #333; padding: 18px; max-width: 780px; margin: auto; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0B3A66; padding-bottom: 12px; margin-bottom: 16px; }
  h1 { margin: 0 0 4px; color: #0B3A66; font-size: 20px; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
  .card { background: #f8f9fa; padding: 10px; border: 1px solid #ddd; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
  th { background: #0B3A66; color: #fff; font-size: 12px; text-transform: uppercase; }
  .right { text-align: right; }
  .note { margin-top: 16px; font-size: 11px; color: #444; background: #fff9e6; padding: 8px 10px; border: 1px solid #f5b51b; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="no-print" style="max-width:780px;margin:0 auto 12px;text-align:right;">
    <button onclick="window.print()" style="padding:8px 16px;background:#0B3A66;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Print / Save as PDF</button>
  </div>
  <div class="box">
    <div class="header">
      <div>
        <h1>${esc(BUSINESS_NAME)}</h1>
        <div>${esc(ADDRESS_FULL)}</div>
        <div>Phone: ${esc(PHONE_DISPLAY)} | Email: ${esc(CONTACT_EMAIL)}</div>
        <div><strong>GSTIN:</strong> ${esc(GSTIN)}</div>
      </div>
      <div class="right">
        <div style="font-size:16px;font-weight:bold;color:#0B3A66;">TAX INVOICE (GTA)</div>
        <div><strong>Invoice No:</strong> ${esc(invNo)}</div>
        <div><strong>Booking Ref:</strong> ${esc(booking.reference_id)}</div>
        <div><strong>Date:</strong> ${esc(new Date(invoice?.issued_at || booking.created_at).toLocaleDateString('en-IN'))}</div>
        <div><strong>SAC Code:</strong> ${esc(invoice?.sac_code || SAC_CODE)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <strong>Billed To (Consignor / Customer):</strong><br/>
        ${esc(booking.company_name || booking.customer_name)}<br/>
        Contact: ${esc(booking.customer_name)} (${esc(booking.phone)})<br/>
        Customer GSTIN: ${esc(invoice?.customer_gstin || booking.gst_number || 'Unregistered')}
      </div>
      <div class="card">
        <strong>Consignment &amp; Fleet Details:</strong><br/>
        Route: ${esc(booking.pickup_location)} &rarr; ${esc(booking.drop_location)}<br/>
        Vehicle: ${esc(booking.assigned_vehicle_number || booking.truck_type || 'Standard')}<br/>
        LR / Bilty No: ${esc(booking.lr_number || 'Pending')} | E-Way Bill: ${esc(booking.eway_bill_number || 'N/A')}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description of Goods Transport Service (SAC ${esc(SAC_CODE)})</th>
          <th>Weight</th>
          <th class="right">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Road Freight Transportation: ${esc(booking.pickup_location)} to ${esc(booking.drop_location)} (${esc(booking.goods_type || 'Commercial Cargo')})</td>
          <td>${esc(booking.weight || 'FTL/PTL')}</td>
          <td class="right">&#8377;${taxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
        </tr>
        ${
          mode === 'fcm_12'
            ? `<tr><td colspan="2" class="right">CGST (6%)</td><td class="right">&#8377;${(invoice?.cgst_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
               <tr><td colspan="2" class="right">SGST (6%)</td><td class="right">&#8377;${(invoice?.sgst_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
               <tr><td colspan="2" class="right">IGST (12%)</td><td class="right">&#8377;${(invoice?.igst_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>`
            : ''
        }
        <tr><td colspan="2" class="right"><strong>Total Invoice Value</strong></td><td class="right"><strong>&#8377;${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td></tr>
        <tr><td colspan="2" class="right">Advance / Paid Received</td><td class="right">&#8377;${paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td colspan="2" class="right"><strong>Balance Payable</strong></td><td class="right"><strong>&#8377;${balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td></tr>
      </tbody>
    </table>

    <div class="note">
      ${
        mode === 'rcm_5'
          ? '<strong>GST Reverse Charge (RCM 5%):</strong> GST on Goods Transport Agency (GTA) service is payable directly by the recipient under Notification No. 13/2017-Central Tax (Rate).'
          : mode === 'fcm_12'
            ? '<strong>Forward Charge (FCM 12%):</strong> GST charged by GTA at 12% with full Input Tax Credit eligibility.'
            : '<strong>Non-GST / Unregistered Summary:</strong> Subject to Jaipur, Rajasthan jurisdiction.'
      }
    </div>
  </div>
</body>
</html>`;

  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

export function openPrintableLorryReceipt(booking: PrintableBookingData) {
  const lrNo = booking.lr_number || `LR-${booking.reference_id}`;
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Lorry Receipt ${esc(lrNo)}</title>
<style>
  body { font-family: Arial, sans-serif; margin: 28px; font-size: 13px; color: #111; }
  .box { border: 2px solid #071F35; padding: 18px; max-width: 780px; margin: auto; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #071F35; padding-bottom: 10px; margin-bottom: 14px; }
  h1 { margin: 0; color: #0B3A66; font-size: 20px; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
  .card { border: 1px solid #bbb; padding: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #bbb; padding: 8px; text-align: left; }
  th { background: #ECE6DD; }
  .sign { display: flex; justify-content: space-between; margin-top: 40px; font-weight: bold; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="no-print" style="max-width:780px;margin:0 auto 12px;text-align:right;">
    <button onclick="window.print()" style="padding:8px 16px;background:#0B3A66;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Print Lorry Receipt (LR)</button>
  </div>
  <div class="box">
    <div class="header">
      <div>
        <h1>${esc(BUSINESS_NAME)}</h1>
        <div>${esc(ADDRESS_FULL)}</div>
        <div>Helpline: ${esc(PHONE_DISPLAY)} | GSTIN: ${esc(GSTIN)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:15px;font-weight:bold;color:#0B3A66;">CONSIGNMENT NOTE / LR</div>
        <div><strong>LR No:</strong> ${esc(lrNo)}</div>
        <div><strong>Booking Ref:</strong> ${esc(booking.reference_id)}</div>
        <div><strong>Date:</strong> ${esc(new Date(booking.created_at).toLocaleDateString('en-IN'))}</div>
      </div>
    </div>
    <div class="grid">
      <div class="card">
        <strong>Consignor / Shipper:</strong><br/>
        ${esc(booking.company_name || booking.customer_name)}<br/>
        Phone: ${esc(booking.phone)}<br/>
        Origin: ${esc(booking.pickup_location)}
      </div>
      <div class="card">
        <strong>Destination &amp; Vehicle:</strong><br/>
        Destination: ${esc(booking.drop_location)}<br/>
        Vehicle No: ${esc(booking.assigned_vehicle_number || 'To Be Assigned')}<br/>
        Driver: ${esc(booking.assigned_driver_name || 'Dispatch Assigned')}
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Goods Description</th>
          <th>Approx Weight</th>
          <th>Service Mode</th>
          <th>E-Way Bill No.</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${esc(booking.goods_type || 'Commercial Goods')}</td>
          <td>${esc(booking.weight || 'Standard')}</td>
          <td>${esc(booking.truck_type || 'FTL')}</td>
          <td>${esc(booking.eway_bill_number || 'As Attached')}</td>
        </tr>
      </tbody>
    </table>
    <div class="sign">
      <div>Consignor Signature</div>
      <div>Driver Signature</div>
      <div>For ${esc(BUSINESS_NAME)}</div>
    </div>
  </div>
</body>
</html>`;

  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

