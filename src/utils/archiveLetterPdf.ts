import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppSettings, ArchivedLetterRecord, SchoolProfile } from '../types.ts';
import { exportBapPdf, exportStandaloneBapPdf } from './bapPdf.ts';
import { formatShortSlashDate, todayTitimangsa, todayYmd } from './dateFormat.ts';
import { exportConsultationPdf } from './konsultasiPdf.ts';
import { exportPerjanjianPdf } from './perjanjianPdf.ts';
import { exportResignationPdf } from './resignationPdf.ts';
import { exportSummonsPdf } from './summonsPdf.ts';

function getSourceLabel(sourceType: ArchivedLetterRecord['sourceType']): string {
  switch (sourceType) {
    case 'pemanggilan':
      return 'Administrasi · Pemanggilan';
    case 'perjanjian':
      return 'Dokumen Perjanjian (SP)';
    case 'pengunduran_diri':
      return 'Administrasi · Pengunduran Diri';
    case 'bap':
      return 'Input Pelanggaran · BAP';
    case 'konsultasi':
      return 'Konsultasi Siswa';
    default:
      return 'Arsip Surat Manual';
  }
}

export async function downloadArchivedLetterPdf(
  entry: ArchivedLetterRecord,
  schoolProfile: SchoolProfile,
  appSettings: Pick<AppSettings, 'defaultNomorPrefix' | 'defaultKotaTitimangsa'>,
): Promise<void> {
  if (entry.attachmentPdfDataUrl) {
    const a = document.createElement('a');
    a.href = entry.attachmentPdfDataUrl;
    const safeSlug = (entry.nomorSurat || entry.nama || 'Surat').replace(/[^a-zA-Z0-9_-]+/g, '-');
    a.download = `Surat-${safeSlug}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  if (entry.sourceType === 'pemanggilan' && entry.summonsData) {
    await exportSummonsPdf(entry.summonsData, schoolProfile, appSettings);
    return;
  }

  if (entry.sourceType === 'perjanjian' && entry.perjanjianData) {
    await exportPerjanjianPdf(entry.perjanjianData, schoolProfile);
    return;
  }

  if (entry.sourceType === 'pengunduran_diri' && entry.resignationData) {
    await exportResignationPdf(entry.resignationData, schoolProfile);
    return;
  }

  if (entry.sourceType === 'bap' && entry.bapData) {
    if (entry.bapData.standalone) {
      await exportStandaloneBapPdf(entry.bapData.standalone, schoolProfile);
      return;
    }
    if (entry.bapData.record) {
      await exportBapPdf(
        entry.bapData.record,
        schoolProfile,
        entry.bapData.handlingTeacher || {
          nama: schoolProfile.namaBpBk || '-',
          nuptk: schoolProfile.nuptkBpBk || '',
        },
        entry.bapData.signatureDataUrl || '',
        entry.bapData.nomorSurat || entry.nomorSurat,
        {
          waliKelasTeacher: entry.bapData.waliKelasTeacher,
          waliKelasSignatureDataUrl: entry.bapData.waliKelasSignatureDataUrl,
          hideBpBk: entry.bapData.hideBpBk,
          hideWaliKelas: entry.bapData.hideWaliKelas,
        },
      );
      return;
    }
  }

  if (entry.sourceType === 'konsultasi' && entry.konsultasiData) {
    await exportConsultationPdf(entry.konsultasiData, schoolProfile);
    return;
  }

  // Fallback for manual Masuk/Keluar record without uploaded PDF
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  let y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((schoolProfile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA').toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Unit Administrasi & Arsip Persuratan BP/BK', pageWidth / 2, y, { align: 'center' });
  y += 4;
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    entry.statusSurat === 'Masuk' ? 'LEMBAR ARSIP SURAT MASUK' : 'LEMBAR ARSIP SURAT KELUAR',
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      cellPadding: 3,
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: pageWidth - marginX * 2 - 46 },
    },
    body: [
      ['Nomor Surat', entry.nomorSurat || '-'],
      ['Status Surat', `Surat ${entry.statusSurat}`],
      ['Waktu Surat', `${formatShortSlashDate(entry.tanggal)} · ${entry.waktu || '08:00'} WIB`],
      ['Nama / Pihak Terkait', entry.kelas ? `${entry.nama} (${entry.kelas})` : entry.nama],
      ['Perihal', entry.perihal || '-'],
      ['Kategori / Sumber', getSourceLabel(entry.sourceType)],
      ['Keterangan', entry.keterangan || '-'],
      ['Dicatat Oleh', entry.createdByName || '-'],
    ],
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
  const sigY = lastY + 16;
  const rightX = pageWidth - marginX - 55;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut'), rightX, sigY);
  doc.text('Koordinator BP/BK', rightX, sigY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaBpBk || '......................', rightX, sigY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkBpBk || '-'}`, rightX, sigY + 28.5);

  const safeSlug = (entry.nomorSurat || entry.nama || 'Surat').replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Arsip-Surat-${entry.statusSurat}-${safeSlug}-${todayYmd()}.pdf`);
}

export async function exportLetterArchiveRegisterPdf(
  records: ArchivedLetterRecord[],
  schoolProfile: SchoolProfile,
  appSettings: Pick<AppSettings, 'defaultKotaTitimangsa'>,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  let y = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    `REKAPITULASI ARSIP SURAT MASUK & KELUAR — ${(schoolProfile.namaMadrasah || 'MTs Santosa').toUpperCase()}`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const totalMasuk = records.filter((r) => r.statusSurat === 'Masuk').length;
  const totalKeluar = records.filter((r) => r.statusSurat === 'Keluar').length;
  doc.text(
    `Total: ${records.length} Surat (Surat Masuk: ${totalMasuk} · Surat Keluar: ${totalKeluar})`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Nomor Surat', 'Waktu', 'Nama', 'Status Surat', 'Perihal', 'Sumber']],
    body:
      records.length > 0
        ? records.map((item, idx) => [
            String(idx + 1),
            item.nomorSurat,
            `${formatShortSlashDate(item.tanggal)}\n${item.waktu} WIB`,
            item.kelas ? `${item.nama}\n(${item.kelas})` : item.nama,
            item.statusSurat,
            item.perihal,
            getSourceLabel(item.sourceType),
          ])
        : [['-', '-', '-', 'Belum ada data arsip surat', '-', '-', '-']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      cellPadding: 2.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 52 },
      2: { cellWidth: 28 },
      3: { cellWidth: 46 },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: 72 },
      6: { cellWidth: 36 },
    },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;
  let sigY = lastY + 10;
  if (sigY + 32 > pageHeight - 10) {
    doc.addPage();
    sigY = 20;
  }
  const rightX = pageWidth - marginX - 60;
  doc.setFontSize(9);
  doc.text(todayTitimangsa(appSettings.defaultKotaTitimangsa || 'Garut'), rightX, sigY);
  doc.text('Koordinator BP/BK', rightX, sigY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaBpBk || '......................', rightX, sigY + 23);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkBpBk || '-'}`, rightX, sigY + 27.5);

  doc.save(`Rekap-Arsip-Surat-${todayYmd()}.pdf`);
}
