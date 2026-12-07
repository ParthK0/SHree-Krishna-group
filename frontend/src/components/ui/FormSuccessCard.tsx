import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, MessageCircle, PhoneCall } from 'lucide-react';
import { PHONE_DISPLAY, PHONE_NUMBER } from '../../lib/constants';

interface SummaryField {
  label: string;
  value: string;
  mono?: boolean;
}

interface FormSuccessCardProps {
  refId: string;
  title: string;
  subtitle: React.ReactNode;
  summaryTitle: string;
  summaryBadge?: string;
  summaryFields: SummaryField[];
  extraFooter?: React.ReactNode;
  promiseTitle?: string;
  promiseText: React.ReactNode;
  waUrl?: string;
  resetLabel: string;
  onReset: () => void;
  secondaryLink?: { label: string; to: string };
}

export const FormSuccessCard: React.FC<FormSuccessCardProps> = ({
  refId,
  title,
  subtitle,
  summaryTitle,
  summaryBadge,
  summaryFields,
  extraFooter,
  promiseTitle = 'Fast Dispatch Response:',
  promiseText,
  waUrl,
  resetLabel,
  onReset,
  secondaryLink,
}) => {
  return (
    <div className="bg-white border border-[#c5beb4] rounded-3xl p-6 sm:p-10 shadow-lg text-center space-y-6 animate-fadeIn">
      <div className="w-16 h-16 rounded-full bg-[#EBF2F9] border border-[#0B3A66]/30 flex items-center justify-center text-[#0B3A66] mx-auto">
        <CheckCircle2 size={36} />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#0B3A66]/10 border border-[#0B3A66]/30 text-[#0B3A66] font-['Space_Mono'] text-xs font-bold">
          <span>Reference ID: {refId}</span>
        </div>
        <h2 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-bold uppercase text-[#1a1f1b]">
          {title}
        </h2>
        <p className="font-['Manrope'] text-xs sm:text-sm text-[#4A554C] max-w-md mx-auto">
          {subtitle}
        </p>
      </div>

      <div className="bg-[#f9f6f2] border border-[#e2dad0] rounded-2xl p-5 text-left max-w-lg mx-auto space-y-3 font-['Manrope'] text-xs text-[#3d4a3f]">
        <div className="font-['Archivo_Narrow'] text-xs font-bold text-[#1a1f1b] uppercase tracking-wider border-b border-[#e2dad0] pb-2 flex items-center justify-between gap-2">
          <span>{summaryTitle}</span>
          {summaryBadge && (
            <span className="text-[#0B3A66] font-['Space_Mono'] font-bold text-[11px]">
              {summaryBadge}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {summaryFields.map((f) => (
            <div key={f.label}>
              <span className="text-neutral-500 block text-[10px] uppercase">{f.label}</span>
              <strong
                className={`text-[#1a1f1b] text-xs ${f.mono ? "font-['Space_Mono']" : ''}`}
              >
                {f.value}
              </strong>
            </div>
          ))}
        </div>
        {extraFooter}
      </div>

      <div className="bg-[#EBF2F9] border border-[#0B3A66]/30 rounded-2xl p-4 max-w-lg mx-auto flex items-center gap-3 text-left">
        <Clock size={22} className="text-[#0B3A66] shrink-0" />
        <p className="font-['Manrope'] text-xs text-[#071F35] leading-snug">
          <strong>{promiseTitle}</strong> {promiseText}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1 max-w-lg mx-auto flex-wrap">
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#0F6A37] hover:bg-[#0b522a] text-white font-['Manrope'] font-bold text-xs uppercase tracking-wider shadow-md transition-colors"
          >
            <MessageCircle size={16} />
            <span>Send on WhatsApp</span>
          </a>
        )}
        <a
          href={`tel:+91${PHONE_NUMBER}`}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#0B3A66] text-white font-['Manrope'] font-bold text-xs uppercase tracking-wider shadow-md hover:bg-[#072442] transition-colors"
        >
          <PhoneCall size={16} className="text-[#F5B51B]" />
          <span>Call {PHONE_DISPLAY}</span>
        </a>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center justify-center px-6 py-3 rounded-full border border-[#c5beb4] font-['Manrope'] font-bold text-xs uppercase tracking-wider text-[#3d4a3f] hover:bg-[#f4f0ea] transition-colors cursor-pointer"
        >
          {resetLabel}
        </button>
        {secondaryLink && (
          <Link
            to={secondaryLink.to}
            className="inline-flex items-center justify-center px-6 py-3 rounded-full border border-[#0B3A66]/30 font-['Manrope'] font-bold text-xs uppercase tracking-wider text-[#0B3A66] hover:bg-[#EBF2F9] transition-colors"
          >
            {secondaryLink.label}
          </Link>
        )}
      </div>
    </div>
  );
};

