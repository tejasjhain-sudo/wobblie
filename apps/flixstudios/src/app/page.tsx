'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Menu, X, CheckCircle2 } from 'lucide-react';

const PRINCIPLES = [
  {
    num: '01',
    title: 'Build with purpose.',
    desc: 'Technology should solve real problems.',
  },
  {
    num: '02',
    title: 'Design for people.',
    desc: 'Every experience should feel intuitive and considered.',
  },
  {
    num: '03',
    title: 'Sweat the details.',
    desc: 'Small details create exceptional products.',
  },
  {
    num: '04',
    title: 'Think beyond today.',
    desc: 'Build with long-term usefulness and quality in mind.',
  },
];

export default function FlixStudiosHomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setFormError('Please fill in your name, email, and message.');
      return;
    }
    setFormError(null);
    setSubmitted(true);
    setForm({ name: '', email: '', subject: '', message: '' });
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#151515]">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 h-16 bg-[#F7F7F5]/90 backdrop-blur-md border-b border-[#E8E8E5]">
        <div className="max-w-6xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between">
          <Link href="/" className="text-sm font-bold tracking-[0.2em] text-[#151515]">
            FLIXSTUDIOS
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-[#777777]">
            <a href="#home" className="hover:text-[#151515] transition-colors">Home</a>
            <a href="#products" className="hover:text-[#151515] transition-colors">Products</a>
            <a href="#journal" className="hover:text-[#151515] transition-colors">Journal</a>
            <a href="#about" className="hover:text-[#151515] transition-colors">About</a>
            <a href="#contact" className="hover:text-[#151515] transition-colors">Contact</a>
          </nav>

          <div className="hidden md:flex items-center">
            <a
              href="#products"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#3457D5] text-white text-xs font-semibold hover:bg-[#2946B3] transition-colors"
            >
              <span>Explore ECHO</span>
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-[#151515]"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-[#FFFFFF] border-b border-[#E8E8E5] px-5 py-4 space-y-3">
            <a href="#home" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">Home</a>
            <a href="#echo" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">ECHO</a>
            <a href="#about" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">About</a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium">Contact</a>
            <a
              href="#products"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#3457D5] text-white text-xs font-semibold"
            >
              <span>Explore ECHO</span>
            </a>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="home" className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-28 pb-24">
        <div className="max-w-4xl space-y-6">
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-tight leading-[1.03] text-[#151515]">
            We build products for what&apos;s next.
          </h1>
          <p className="text-lg sm:text-xl text-[#777777] leading-relaxed max-w-2xl">
            FlixStudios is an independent technology company focused on building thoughtful digital products and experiences.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href="#products"
              className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-[#3457D5] text-white text-sm font-semibold hover:bg-[#2946B3] transition-colors"
            >
              <span>Explore ECHO</span>
            </a>
            <a
              href="#about"
              className="inline-flex items-center px-6 py-3 rounded-full bg-[#FFFFFF] border border-[#E8E8E5] text-[#151515] text-sm font-medium hover:border-[#151515] transition-colors"
            >
              About FlixStudios
            </a>
          </div>
        </div>

        {/* Art-directed Hero Device Composition */}
        <div className="mt-16 relative">
          <div className="rounded-2xl bg-[#FFFFFF] border border-[#E8E8E5] p-2 sm:p-4 shadow-sm lg:mr-24">
            <img
              src="/assets/01_echo_homepage_desktop.png"
              alt="ECHO desktop experience"
              className="w-full rounded-xl border border-[#E8E8E5]"
            />
          </div>
          <div className="hidden lg:block absolute -bottom-8 right-0 w-64 rounded-[32px] bg-[#151515] p-2.5 shadow-xl">
            <img
              src="/assets/08_echo_homepage_mobile.png"
              alt="ECHO mobile experience"
              className="w-full rounded-[24px]"
            />
          </div>
        </div>
      </section>

      {/* Meet ECHO — Product Launch Showcase */}
      <section id="products" className="border-t border-[#E8E8E5] bg-[#FFFFFF] py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-24">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#EEF2FF] text-[#3457D5] text-[11px] font-semibold uppercase tracking-[0.14em]">
              CURRENTLY BUILDING
            </span>
            <h2 className="text-4xl sm:text-6xl font-semibold tracking-tight text-[#151515]">
              ECHO
            </h2>
            <p className="text-lg sm:text-2xl text-[#151515] font-medium">
              Be heard. Find your people.
            </p>
            <p className="text-base sm:text-lg text-[#777777] leading-relaxed">
              A social platform we&apos;re building to help people express themselves, discover new perspectives and find meaningful connections.
            </p>
          </div>

          {/* Chapter 1: Discover */}
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#151515]">
                Discover new perspectives.
              </h3>
              <p className="text-base text-[#777777] leading-relaxed">
                Explore conversations shaped by shared interests and curiosity — not just follower counts.
              </p>
            </div>
            <div className="lg:col-span-7 rounded-2xl bg-[#F7F7F5] border border-[#E8E8E5] p-3">
              <img
                src="/assets/04_echo_discover.png"
                alt="ECHO Discover"
                className="w-full rounded-xl border border-[#E8E8E5]"
              />
            </div>
          </div>

          {/* Chapter 2: Anonymous Stories & Conversations */}
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 order-2 lg:order-1 rounded-2xl bg-[#F7F7F5] border border-[#E8E8E5] p-3">
              <img
                src="/assets/09_echo_stories.png"
                alt="ECHO Anonymous Stories"
                className="w-full rounded-xl border border-[#E8E8E5]"
              />
            </div>
            <div className="lg:col-span-5 order-1 lg:order-2 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#151515]">
                Have conversations that matter.
              </h3>
              <p className="text-base text-[#777777] leading-relaxed">
                Threaded discussions, thoughtful questions, and space for both public identity and anonymous stories.
              </p>
            </div>
          </div>

          {/* Chapter 3: Profiles & Drops */}
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#151515]">
                Express yourself.
              </h3>
              <p className="text-base text-[#777777] leading-relaxed">
                Share 24-hour moments through ECHO Drops, curate your public profile, and connect in real time.
              </p>
              <a
                href="#contact"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3457D5] hover:underline"
              >
                <span>Get in touch</span>
              </a>
            </div>
            <div className="lg:col-span-7 rounded-2xl bg-[#F7F7F5] border border-[#E8E8E5] p-3">
              <img
                src="/assets/06_echo_profile.png"
                alt="ECHO User Profile"
                className="w-full rounded-xl border border-[#E8E8E5]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* About FlixStudios */}
      <section id="about" className="border-t border-[#E8E8E5] py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-16">
          <div className="max-w-3xl space-y-4">
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#151515]">
              Built on curiosity. Driven by possibility.
            </h2>
            <p className="text-base sm:text-xl text-[#777777] leading-relaxed">
              FlixStudios is an independent technology company focused on building useful, thoughtfully designed digital products — starting with ECHO.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-8 border-t border-[#E8E8E5]">
            {PRINCIPLES.map((p) => (
              <div key={p.num} className="space-y-2">
                <p className="text-xs font-semibold text-[#3457D5]">{p.num}</p>
                <h3 className="text-base font-semibold text-[#151515]">{p.title}</h3>
                <p className="text-sm text-[#777777] leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Inside the Studio & Journal */}
      <section id="journal" className="border-t border-[#E8E8E5] bg-[#FFFFFF] py-20 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#3457D5]">
              INSIDE THE STUDIO
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-[#151515]">
              Journal &amp; Progress
            </h2>
          </div>
          <div className="grid md:grid-cols-2 gap-8 border-t border-[#E8E8E5] pt-8">
            <article className="space-y-2">
              <p className="text-xs text-[#777777]">Product Engineering</p>
              <h3 className="text-lg font-semibold text-[#151515]">
                Designing ECHO around conversations, not vanity metrics
              </h3>
              <p className="text-sm text-[#777777] leading-relaxed">
                We are actively building ECHO&apos;s feed, Anonymous Stories, ECHO Drops, and real-time messaging with a focus on clarity and human connection.
              </p>
            </article>
            <article className="space-y-2">
              <p className="text-xs text-[#777777]">Company</p>
              <h3 className="text-lg font-semibold text-[#151515]">
                Why FlixStudios is focused on one flagship product
              </h3>
              <p className="text-sm text-[#777777] leading-relaxed">
                Building one product well requires discipline. Our current focus is shipping, testing, and refining ECHO.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Final Brand Moment */}
      <section className="border-t border-[#E8E8E5] bg-[#151515] text-white py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 text-center space-y-6">
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight">
            What&apos;s next starts with an idea.
          </h2>
          <p className="text-base sm:text-lg text-white/70 max-w-xl mx-auto">
            We&apos;re building the future one thoughtful product at a time.
          </p>
          <div className="pt-2">
            <a
              href="#contact"
              className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-[#3457D5] text-white text-sm font-semibold hover:bg-[#2946B3] transition-colors"
            >
              <span>Contact Us</span>
            </a>
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="border-t border-[#E8E8E5] bg-[#FFFFFF] py-20 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight text-[#151515]">
              Let&apos;s build something meaningful.
            </h2>
            <p className="text-sm text-[#777777] leading-relaxed">
              For partnerships, ecosystem enquiries, or product feedback, reach out using the form.
            </p>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="rounded-2xl border border-[#E8E8E5] bg-[#F7F7F5] p-6 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#151515]">Enquiry recorded</p>
                  <p className="text-xs text-[#777777] mt-1">
                    Thank you for reaching out. Note: configure an email delivery endpoint to forward submissions to your business inbox.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                {formError && <p className="text-xs text-red-600">{formError}</p>}
                <div className="grid sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    placeholder="Name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-[#E8E8E5] bg-[#F7F7F5] px-4 py-2.5 text-sm focus:outline-none focus:border-[#3457D5]"
                  />
                  <input
                    type="email"
                    placeholder="Email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-[#E8E8E5] bg-[#F7F7F5] px-4 py-2.5 text-sm focus:outline-none focus:border-[#3457D5]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Subject"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full rounded-xl border border-[#E8E8E5] bg-[#F7F7F5] px-4 py-2.5 text-sm focus:outline-none focus:border-[#3457D5]"
                />
                <textarea
                  rows={4}
                  placeholder="Message"
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full rounded-xl border border-[#E8E8E5] bg-[#F7F7F5] px-4 py-2.5 text-sm focus:outline-none focus:border-[#3457D5]"
                />
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#3457D5] text-white text-sm font-semibold hover:bg-[#2946B3] transition-colors"
                >
                  Send Message
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E8E8E5] py-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#777777]">
          <div className="space-y-1">
            <p className="font-bold tracking-[0.2em] text-[#151515]">FLIXSTUDIOS</p>
            <p>Independent technology company. Creators of ECHO.</p>
          </div>
          <div className="flex flex-wrap gap-5">
            <a href="#home" className="hover:text-[#151515]">Home</a>
            <a href="#products" className="hover:text-[#151515]">Products</a>
            <a href="#journal" className="hover:text-[#151515]">Journal</a>
            <a href="#about" className="hover:text-[#151515]">About</a>
            <a href="#contact" className="hover:text-[#151515]">Contact</a>
          </div>
          <p>© {new Date().getFullYear()} FlixStudios</p>
        </div>
      </footer>
    </div>
  );
}
