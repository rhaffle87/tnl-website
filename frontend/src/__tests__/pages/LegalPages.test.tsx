import { screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PrivacyPage, TermsPage } from '@/pages/LegalPages';
import { renderWithProviders } from './test-utils';

describe('LegalPages — PrivacyPage & TermsPage', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    window.print = vi.fn();
  });

  describe('PrivacyPage', () => {
    it('renders official document title, version 2026.3, and effective date', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      // Check document headers and metadata badge
      expect(screen.getByRole('heading', { level: 1, name: /Kebijakan Privasi/i })).toBeInTheDocument();
      expect(screen.getAllByText(/2026\.3/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/19 Desember 2026/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Laboratorium Jaringan Telekomunikasi/i).length).toBeGreaterThan(0);
    });

    it('renders UU PDP No. 27/2022 legal framework basis and quick highlights', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      expect(screen.getAllByText(/Undang-Undang Republik Indonesia Nomor 27 Tahun 2022/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/RINGKASAN CEPAT \(TL;DR\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Nol pelacak iklan/i)).toBeInTheDocument();
      expect(screen.getByText(/Cadangan terkompresi dengan akses terbatas/i)).toBeInTheDocument();
      expect(screen.queryByText(/Cadangan terenkripsi dengan rotasi/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Kompresi tidak berarti enkripsi/i)).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Kategori data pribadi' })).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('region', { name: 'Penyimpanan browser dan cookie' })).toHaveAttribute('tabindex', '0');
      expect(screen.queryByText(/PII-Free Public Data Separation|Pemisahan Data Publik Bebas PII/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Pembatasan Field Publik/i)).toBeInTheDocument();
      expect(screen.getByText(/hash kata sandi bcrypt/i)).toBeInTheDocument();
    });

    it('renders external services, tandem mail (Resend & Brevo), announcement portal, and RBAC accurately', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      expect(screen.getByText(/Cloudflare, Inc\./i)).toBeInTheDocument();
      expect(screen.getAllByText(/Turnstile/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Basis Data Pendaftaran, Antrean Email \(Outbox\) & CMS Internal/i)).toBeInTheDocument();
      expect(screen.getByText(/Data pendaftaran disimpan di basis data MongoDB/i)).toHaveTextContent(/panitia berwenang melalui CMS/);
      expect(screen.getByText(/Data pendaftaran disimpan di basis data MongoDB/i)).toHaveTextContent(/ekspor CSV\/XLSX secara manual/);
      expect(screen.getByText(/Pengiriman Email Transaksional & Kegiatan — Resend & Brevo/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Resend \(domain labtnl\.site, region Tokyo ap-northeast-1\)/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Brevo \(domain mail\.labtnl\.site\)/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Cek Pengumuman Seleksi/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Kontrol Akses Divisi \(RBAC\) & Audit Log Berantai Hash/i)).toBeInTheDocument();
      expect(screen.queryByText(/Google Workspace|Google Sheets|Apps Script|webhook/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Google Maps Embed/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Google OIDC/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/\/api\/public\/performance/i).length).toBeGreaterThan(0);
    });

    it('renders contact desk and data subject rights with SLA of 3x24 hours', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      expect(screen.getAllByText(/3×24 Jam/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/telconnetlab@gmail\.com/i).length).toBeGreaterThan(0);
    });

    it('triggers window.print when clicking Cetak / Simpan PDF', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      const printBtn = screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i });
      fireEvent.click(printBtn);
      expect(window.print).toHaveBeenCalledTimes(1);
    });

    it('scrolls to section when TOC link is clicked', () => {
      const scrollIntoViewMock = vi.fn();
      window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      const tocButton = screen.getByTestId('toc-link-sec-5');
      fireEvent.click(tocButton);
      expect(scrollIntoViewMock).toHaveBeenCalled();
      expect(tocButton).toHaveAttribute('aria-current', 'location');
    });

    it('discloses browser storage keys that match the application constants', () => {
      renderWithProviders(<PrivacyPage />, { route: '/privacy' });

      const text = document.body.textContent || '';
      expect(text).toContain('tnl-locale');
      expect(text).toContain('tnl-theme');
      expect(text).toContain('tnl-announcement-');
      expect(text).toContain('tnl-dismiss-reg-bar');
      expect(text).toContain('tnl-chunk-reload-at');
      expect(text).toContain('tnl_session');
      expect(text).toContain('14 Hari / Saat Logout');
      expect(text).toContain('tnl_google_state');
      expect(text).toContain('tnl_google_challenge');
      expect(text).toContain('tnl-admin-nav-collapsed');
      expect(text).toContain('tnl-theme-tokens');
      // Legacy inaccurate names must not reappear.
      expect(text).not.toContain('mobile-reg-cta-dismissed');
    });
  });

  describe('TermsPage', () => {
    it('renders official document title, version 2026.3, and academic scope', () => {
      renderWithProviders(<TermsPage />, { route: '/terms' });

      expect(screen.getByRole('heading', { level: 1, name: /Ketentuan Penggunaan/i })).toBeInTheDocument();
      expect(screen.getAllByText(/2026\.3/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/19 Desember 2026/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/POIN UTAMA KETENTUAN/i)).toBeInTheDocument();
    });

    it('renders certificate verification rules, announcement portal scope, and intellectual property terms', () => {
      renderWithProviders(<TermsPage />, { route: '/terms' });

      expect(screen.getAllByText(/Keabsahan Portal Verifikasi e-Sertifikat/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/\/activity\/events\/:slug\/announcement/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Hak Cipta & Lisensi Modul/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Penggunaan yang Diizinkan & Batasan Perilaku \(UU ITE\)/i).length).toBeGreaterThan(0);
    });

    it('triggers window.print when clicking Cetak / Simpan PDF', () => {
      renderWithProviders(<TermsPage />, { route: '/terms' });

      const printBtn = screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i });
      fireEvent.click(printBtn);
      expect(window.print).toHaveBeenCalledTimes(1);
    });
  });
});
