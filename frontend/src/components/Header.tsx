import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home, Menu, X, Truck, Phone, Info, Building2,
  MessageSquare, Calendar, MapPin, BookOpen, ChevronDown, User, Search,
  LogOut, Shield, ArrowRight
} from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { useNavigate } from 'react-router-dom';

interface NavLinkItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

export const Header: React.FC = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setMoreDropdownOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMoreDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close dropdown when route changes
  useEffect(() => {
    setMoreDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [location]);

  const handleNavClick = (href: string) => {
    if (href.includes('#')) {
      const [path, hash] = href.split('#');
      if (location.pathname === path || (path === '/' && location.pathname === '')) {
        const element = document.getElementById(hash);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }
  };

  // Primary Links with Home and unified Services option
  const primaryLinks: NavLinkItem[] = [
    { name: 'Home', href: '/', icon: Home },
    { name: 'About Us', href: '/about', icon: Building2 },
    { name: 'Services', href: '/book-truck', icon: Truck },
    { name: 'Routes', href: '/routes', icon: MapPin },
    { name: 'Blog', href: '/blog', icon: BookOpen },
    { name: 'Contact Us', href: '/contact', icon: Phone },
  ];

  // Secondary Links for "More" Dropdown
  const moreLinks: NavLinkItem[] = [
    { name: user ? 'My Account' : 'Account Login', href: user ? '/dashboard' : '/login', icon: User },
    { name: 'Track Shipment', href: '/track', icon: Search },
    { name: 'How It Works', href: '/#how-it-works', icon: Info },
    { name: 'Quick Enquiry', href: '/contact#enquiry', icon: MessageSquare },
    { name: 'Register Vehicle', href: '/register-truck', icon: Calendar },
  ];

  const isMoreActive = moreLinks.some(
    (link) => location.pathname === link.href.split('#')[0] && (link.href.includes('#') ? location.hash === `#${link.href.split('#')[1]}` : true)
  );

  const isHomePage = location.pathname === '/';
  const isTransparentHero = isHomePage && !scrolled;

  return (
    <>
      <header
        className={`${isHomePage ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
          } z-50 w-full flex items-center justify-between transition-all duration-500 ease-out ${isTransparentHero
            ? 'px-3 sm:px-6 md:px-12 py-3 sm:py-4 bg-transparent border-b border-transparent shadow-none'
            : `px-4 md:px-12 bg-[#ECE6DD]/95 backdrop-blur-md border-b border-[#c5beb4]/50 shadow-md ${scrolled ? 'py-1.5 md:py-2' : 'py-2 md:py-2.5'
            }`
          }`}
      >
        <Link to="/" className="flex items-center gap-1.5 sm:gap-2 group flex-1 lg:flex-initial min-w-0 mr-2 lg:mr-0">
          <img
            alt="Shree Krishna Transport Network Logo"
            className={`object-contain transition-all duration-300 shrink-0 ${scrolled ? 'h-8 sm:h-9 md:h-8' : 'h-8 xs:h-9 sm:h-11 md:h-9.5'
              } ${isTransparentHero ? 'drop-shadow-md' : ''}`}
            src="/images/logo.png"
          />
          <span
            className={`font-['Archivo_Narrow'] font-extrabold tracking-tight uppercase transition-all duration-300 ${scrolled ? 'text-[12px] xs:text-sm sm:text-base md:text-base' : 'text-[13px] xs:text-[15px] sm:text-lg md:text-base lg:text-base xl:text-lg'
              } ${isTransparentHero ? 'text-white drop-shadow-md' : 'text-[#1a1f1b]'
              } leading-tight truncate md:overflow-visible`}
          >
            SHREE KRISHNA TRANSPORT NETWORK
          </span>
        </Link>

        {/* Desktop Navigation: Perfectly Center-Aligned Pill Capsule */}
        <nav
          className={`hidden lg:flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full transition-all duration-300 lg:absolute lg:left-1/2 lg:top-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2 z-10 ${isTransparentHero
            ? 'bg-[#071F35]/35 hover:bg-[#071F35]/50 backdrop-blur-md border border-white/20 shadow-sm text-white'
            : 'bg-white/90 backdrop-blur-md border border-[#c5beb4]/40 shadow-sm text-[#3d4a3f]'
            }`}
        >
          {primaryLinks.map((link) => {
            const isActive =
              link.href === '/'
                ? location.pathname === '/'
                : link.href === '/book-truck'
                  ? location.pathname === '/book-truck'
                  : location.pathname + location.search === link.href;

            const isHome = link.name === 'Home';

            // User requirement:
            // 1. While on Hero page at top (isTransparentHero): Home & Contact Us should NOT be highlighted
            // 2. When scrolled down: ONLY Home button should get blue
            // 3. When scrolling back to Hero page: Home should NOT be highlighted
            // 4. On other pages: only the current page is highlighted in blue
            let linkStyle = '';
            if (isTransparentHero) {
              linkStyle = 'text-[#D9E4EE] hover:text-white hover:bg-white/10';
            } else if (isHomePage) {
              if (scrolled && isHome) {
                linkStyle = 'bg-[#0B3A66] text-white shadow-sm';
              } else {
                linkStyle = 'text-[#3d4a3f] hover:text-[#0B3A66] hover:bg-neutral-100';
              }
            } else if (isActive) {
              linkStyle = 'bg-[#0B3A66] text-white shadow-sm';
            } else {
              linkStyle = 'text-[#3d4a3f] hover:text-[#0B3A66] hover:bg-neutral-100';
            }

            return (
              <Link
                key={link.name}
                to={link.href}
                onClick={() => handleNavClick(link.href)}
                className={`font-['Manrope'] text-xs font-bold transition-all uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ${linkStyle}`}
              >
                <span>{link.name}</span>
                {link.badge && (
                  <span
                    className="text-[9px] px-1.5 py-0.2 rounded-full font-['Space_Mono'] font-bold bg-[#F5B51B] text-[#071F35]"
                  >
                    {link.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* "More" Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setMoreDropdownOpen(!moreDropdownOpen)}
              onMouseEnter={() => setMoreDropdownOpen(true)}
              aria-expanded={moreDropdownOpen}
              aria-haspopup="true"
              className={`font-['Manrope'] text-xs font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-1 px-3 py-1.5 rounded-full transition-colors ${isMoreActive || moreDropdownOpen
                ? isTransparentHero
                  ? 'bg-[#F5B51B] text-[#071F35]'
                  : 'text-white bg-[#0B3A66]'
                : isTransparentHero
                  ? 'text-[#D9E4EE] hover:text-[#F5B51B] hover:bg-white/10'
                  : 'text-[#3d4a3f] hover:text-[#0B3A66] hover:bg-neutral-100'
                }`}
            >
              <span>More</span>
              <ChevronDown
                size={13}
                className={`transition-transform duration-200 ${moreDropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {/* Dropdown Menu */}
            {moreDropdownOpen && (
              <div
                onMouseLeave={() => setMoreDropdownOpen(false)}
                className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-[#c5beb4]/60 py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
              >
                {moreLinks.map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.name}
                      to={link.href}
                      onClick={() => {
                        setMoreDropdownOpen(false);
                        handleNavClick(link.href);
                      }}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-['Manrope'] font-bold text-[#3d4a3f] hover:text-[#0B3A66] hover:bg-[#F4EFE6] transition-colors uppercase tracking-wider"
                    >
                      <Icon size={15} className="text-[#0B3A66]/70 shrink-0" />
                      <span>{link.name}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions: Account + Quick Quote pill + Mobile Hamburger */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <Link
            to={user ? '/dashboard' : '/login'}
            aria-label={user ? 'Open Account Dashboard' : 'Sign In to Account'}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-full font-['Manrope'] font-bold text-[11px] sm:text-xs uppercase tracking-wider border transition-all duration-200 whitespace-nowrap ${
              isTransparentHero
                ? 'border-white/30 bg-[#071F35]/35 backdrop-blur-md text-white hover:bg-white/15'
                : 'border-[#c5beb4] text-[#0B3A66] bg-white/90 hover:border-[#0B3A66]'
            }`}
          >
            <User size={13} className="sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="sm:hidden">{user ? 'Account' : 'Sign In'}</span>
            <span className="hidden sm:inline">{user ? 'Dashboard' : 'Sign In'}</span>
          </Link>

          <Link
            to="/book-truck"
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider shadow-sm hover:shadow-md transition-all duration-200"
          >
            <span>Get Quote</span>
            <ChevronDown size={14} className="-rotate-90" />
          </Link>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation Menu"
            className={`lg:hidden p-2 rounded-xl transition-all focus:outline-none ${isTransparentHero
              ? 'text-white bg-[#071F35]/35 hover:bg-[#071F35]/60 border border-white/20 backdrop-blur-md'
              : 'text-[#1a1f1b] bg-white/80 hover:bg-[#dcd5c9] border border-[#c5beb4]/40'
              }`}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
        aria-hidden={!mobileMenuOpen}
        className={`fixed top-0 right-0 z-50 h-[100dvh] w-80 max-w-[88vw] bg-[#071F35] text-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl transform transition-transform duration-300 ease-in-out lg:hidden flex flex-col justify-between overflow-y-auto ${mobileMenuOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
          }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-neutral-700/80">
            <span className="font-bold text-base text-white uppercase tracking-tight font-['Archivo_Narrow']">
              Navigation Menu
            </span>
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X size={22} />
            </button>
          </div>

          {/* Mobile Account / Sign-In Card */}
          <div className="rounded-xl bg-[#0B3A66]/65 border border-[#85B7EB]/20 p-3.5 space-y-2.5">
            {user ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-['Space_Mono'] uppercase tracking-wider text-[#85B7EB]">
                      {profile?.role || 'customer'} account
                    </div>
                    <div className="font-['Manrope'] font-bold text-xs text-white truncate">
                      {profile?.full_name || user.email || 'Partner'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void signOut().then(() => navigate('/'));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-red-500/20 text-[10px] font-bold uppercase text-neutral-200 hover:text-white shrink-0"
                  >
                    <LogOut size={12} />
                    <span>Sign Out</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-white text-[#071F35] font-['Manrope'] font-extrabold text-[11px] uppercase tracking-wider"
                  >
                    <User size={13} />
                    <span>Dashboard</span>
                  </Link>
                  {profile?.role === 'admin' ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#F5B51B] text-[#071F35] font-['Manrope'] font-extrabold text-[11px] uppercase tracking-wider"
                    >
                      <Shield size={13} />
                      <span>Admin</span>
                    </Link>
                  ) : (
                    <Link
                      to="/track"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#071F35] border border-white/20 text-white font-['Manrope'] font-bold text-[11px] uppercase tracking-wider"
                    >
                      <Search size={13} />
                      <span>Track</span>
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-[10px] font-['Space_Mono'] uppercase tracking-widest text-[#85B7EB] font-bold">
                  Customer &amp; Fleet Portal
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-white text-[#071F35] font-['Manrope'] font-extrabold text-[11px] uppercase tracking-wider shadow-sm"
                  >
                    <User size={13} />
                    <span>Sign In</span>
                  </Link>
                  <Link
                    to="/track"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#071F35] border border-white/20 text-white font-['Manrope'] font-bold text-[11px] uppercase tracking-wider"
                  >
                    <Search size={13} />
                    <span>Track Load</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Primary Navigation Section */}
          <div>
            <div className="text-[10px] font-['Space_Mono'] uppercase tracking-widest text-[#85B7EB] font-bold mb-2">
              Primary Quick Links
            </div>
            <nav className="flex flex-col gap-1">
              {primaryLinks.map((link) => {
                const Icon = link.icon;
                const isActive =
                  link.href === '/'
                    ? location.pathname === '/'
                    : link.href === '/book-truck'
                      ? location.pathname === '/book-truck'
                      : location.pathname + location.search === link.href;

                const isHome = link.name === 'Home';
                const isItemActive =
                  isTransparentHero
                    ? false
                    : isHomePage
                      ? scrolled && isHome
                      : isActive;

                return (
                  <Link
                    key={link.name}
                    to={link.href}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNavClick(link.href);
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-lg font-['Manrope'] font-bold text-xs transition-all uppercase tracking-wider ${isItemActive
                      ? 'bg-[#0B3A66] text-white'
                      : 'text-neutral-200 hover:text-white hover:bg-[#0B3A66]/30'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon size={16} className={isItemActive ? 'text-white' : 'text-[#85B7EB]'} />
                      <span>{link.name}</span>
                    </div>
                    {link.badge && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-['Space_Mono'] font-bold ${isItemActive ? 'bg-[#F5B51B] text-[#071F35]' : 'bg-[#0B3A66]/30 text-[#85B7EB]'
                        }`}>
                        {link.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Secondary / More Section */}
          <div className="pt-4 border-t border-neutral-800">
            <div className="text-[10px] font-['Space_Mono'] uppercase tracking-widest text-neutral-400 font-bold mb-2">
              More Services & Info
            </div>
            <nav className="flex flex-col gap-1">
              {moreLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.name}
                    to={link.href}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNavClick(link.href);
                    }}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg font-['Manrope'] font-semibold text-xs text-neutral-300 hover:text-white hover:bg-neutral-800/80 transition-all uppercase tracking-wider"
                  >
                    <Icon size={15} className="text-neutral-500" />
                    <span>{link.name}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom Booking CTA */}
        <div className="pt-5 mt-5 border-t border-neutral-800 shrink-0">
          <Link
            to="/book-truck"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full flex items-center justify-center gap-2 bg-[#F5B51B] text-[#071F35] font-['Manrope'] font-extrabold text-xs py-3 rounded-xl uppercase tracking-wider shadow-md hover:bg-[#E0A212] transition-colors"
          >
            <Truck size={15} />
            <span>Book Transport Services</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </aside>
    </>
  );
};
