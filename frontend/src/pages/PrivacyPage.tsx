import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BUSINESS_NAME, CONTACT_EMAIL, PHONE_DISPLAY } from '../lib/constants';
import { useSEO } from '../lib/useSEO';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-3 pb-6 border-b border-[#e2dad0] last:border-0 last:pb-0">
    <h2 className="font-['Archivo_Narrow'] text-xl font-bold uppercase text-[#1a1f1b]">{title}</h2>
    <div className="font-['Manrope'] text-sm text-[#4A554C] leading-relaxed space-y-2">{children}</div>
  </div>
);

export const PrivacyPage: React.FC = () => {
  useSEO({
    title: 'Privacy Policy | Shree Krishna Transport Network',
    description:
      'Privacy policy and data protection standards of Shree Krishna Transport Network for consignors, fleet owners, and drivers.',
    canonicalPath: '/privacy-policy',
  });

  return (
    <div className="min-h-screen bg-[#ECE6DD] py-6 md:py-10 px-4 md:px-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-['Manrope'] text-xs font-bold text-[#0B3A66] hover:text-[#071F35] uppercase tracking-wider transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </Link>
          <div className="font-['Space_Mono'] text-xs text-[#5a665c]">
            Home / <span className="text-[#0B3A66] font-bold">Privacy Policy</span>
          </div>
        </div>

        <div className="bg-white border border-[#c5beb4] rounded-2xl p-6 md:p-10 shadow-sm space-y-8">
          <div>
            <h1 className="font-['Archivo_Narrow'] text-3xl md:text-4xl font-bold uppercase text-[#1a1f1b]">
              Privacy Policy
            </h1>
            <p className="font-['Manrope'] text-xs text-[#6b786d] mt-2">
              Last updated: December 2026
            </p>
          </div>

          <Section title="1. Information We Collect">
            <p>
              When you register an account or submit booking, fleet registration, or enquiry forms on
              our platform, we collect:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Account &amp; Personal Details:</strong> Full name, mobile number, email
                address, and login identifiers (Email or Google OAuth).
              </li>
              <li>
                <strong>Business &amp; Billing Details:</strong> Company name, GSTIN, PAN, and saved
                pickup/drop warehouse addresses for GST tax invoicing.
              </li>
              <li>
                <strong>Shipment Details:</strong> Pickup and drop locations, cargo description,
                weight, vehicle preference, and Lorry Receipt / E-Way Bill references.
              </li>
              <li>
                <strong>Fleet &amp; KYC Documents (Drivers/Transporters):</strong> Driving Licence
                number, Vehicle Registration number, and uploaded compliance documents (RC, DL,
                Insurance, Fitness, Permit) stored in private access-controlled buckets.
              </li>
            </ul>
          </Section>

          <Section title="2. Infrastructure, Analytics & Third-Party Services">
            <p>To operate our logistics platform reliably and prevent automated abuse, we use:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Supabase (Auth, PostgreSQL &amp; Private Storage):</strong> Securely stores
                user profiles, bookings, fleet compliance records, and encrypted KYC/POD files with
                Row-Level Security (RLS).
              </li>
              <li>
                <strong>Cloudflare Turnstile:</strong> Protects public booking and enquiry forms
                against spam bots.
              </li>
              <li>
                <strong>Google Analytics &amp; Vercel Analytics:</strong> Measures aggregate traffic
                and page performance.
              </li>
              <li>
                <strong>WhatsApp, Email &amp; Optional Razorpay Checkout:</strong> Dispatches trip
                updates, quotations, and (when enabled) processes online advance payments securely
                without storing card numbers on our servers.
              </li>
            </ul>
          </Section>

          <Section title="3. How We Use & Protect Data">
            <p>Your submitted information is used exclusively to:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Verify transport partners, assign vehicles, and provide freight quotations</li>
              <li>Issue Lorry Receipts (LR), GST Tax Invoices, and Proof of Delivery (POD)</li>
              <li>Deliver shipment status notifications via your Dashboard, WhatsApp, and Email</li>
              <li>Never sell or rent customer or driver contact information to third-party brokers</li>
            </ul>
            <p>
              Private KYC and trip documents are accessible only to the owning authenticated user
              and authorized dispatch administrators via short-lived signed URLs.
            </p>
          </Section>

          <Section title="4. Data Retention, Correction & Deletion">
            <p>
              We retain freight, invoice, and compliance records for statutory GST and audit
              periods. Account holders may update their billing profile and saved addresses anytime
              in <Link to="/dashboard" className="text-[#0B3A66] underline font-bold">My Account</Link>,
              or request correction/deletion by contacting our Grievance Officer.
            </p>
          </Section>

          <Section title="5. Grievance Officer & Contact">
            <p>
              In accordance with Indian Information Technology and Digital Personal Data Protection
              guidelines, privacy queries may be directed to:
            </p>
            <p>
              <strong>Grievance Officer:</strong> Deepesh Kumar ({BUSINESS_NAME})
            </p>
            <p>
              <strong>Email:</strong>{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#0B3A66] underline">
                {CONTACT_EMAIL}
              </a>
            </p>
            <p>
              <strong>Phone / WhatsApp:</strong> {PHONE_DISPLAY}
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
};
