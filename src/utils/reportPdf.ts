import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolProfile, ViolationRecord } from '../types.ts';
import { formatShortSlashDate, todayTitimangsa, todayYmd } from './dateFormat.ts';

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk PDF.'));
    img.src = dataUrl;
  });
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return 'WEBP';
  }
  return 'PNG';
}

export interface ReportBreakdown {
  total: number;
  ringan: number;
  sedang: number;
  berat: number;
  selesai: number;
  proses: number;
  belum: number;
}

export async function exportReportPdf(
  records: ViolationRecord[],
  breakdown: ReportBreakdown,
  schoolProfile: SchoolProfile,
  options: {
    appName?: string;
    dateFrom?: string;
    dateTo?: string;
    angkatanFilter?: string;
    kelasFilter?: string;
    kategoriFilter?: string;
    statusFilter?: string;
    kotaTitimangsa?: string;
    ttdKepala?: string;
    ttdBpBk?: string;
  } = {},
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let cursorY = 12;

  // Kop Sekolah / Header
  if (schoolProfile.kopSekolahDataUrl) {
    try {
      const dims = await loadImageDimensions(schoolProfile.kopSekolahDataUrl);
      const ratio = dims.height / dims.width;
      let drawW = contentWidth;
      let drawH = drawW * ratio;
      if (drawH > 32) {
        drawH = 32;
        drawW = drawH / ratio;
      }
      const drawX = marginX + (contentWidth - drawW) / 2;
      doc.addImage(
        schoolProfile.kopSekolahDataUrl,
        getImageFormat(schoolProfile.kopSekolahDataUrl),
        drawX,
        cursorY,
        drawW,
        drawH,
      );
      cursorY += drawH + 3;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      cursorY += 7;
    } catch {
      cursorY += 4;
    }
  } else {
    if (schoolProfile.logoDataUrl) {
      try {
        doc.addImage(
          schoolProfile.logoDataUrl,
          getImageFormat(schoolProfile.logoDataUrl),
          marginX,
          cursorY,
          16,
          16,
        );
      } catch {
        // Ignore broken optional logo
      }
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(
      (schoolProfile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA').toUpperCase(),
      pageWidth / 2,
      cursorY + 6,
      { align: 'center' },
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Bimbingan Penyuluhan / Bimbingan Konseling (BP/BK)', pageWidth / 2, cursorY + 11, {
      align: 'center',
    });
    cursorY += 18;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 7;
  }

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(0, 0, 0);
  doc.text('LAPORAN REKAPITULASI PELANGGARAN & KONSELING SISWA', pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 5;

  const filterParts: string[] = [
    schoolProfile.namaMadrasah || 'Madrasah',
    `Periode: ${options.dateFrom ? formatShortSlashDate(options.dateFrom) : 'Awal'} s.d. ${options.dateTo ? formatShortSlashDate(options.dateTo) : 'Sekarang'}`,
  ];
  if (options.kelasFilter && options.kelasFilter !== 'ALL') {
    filterParts.push(`Kelas: ${options.kelasFilter}`);
  } else if (options.angkatanFilter && options.angkatanFilter !== 'ALL') {
    filterParts.push(`Kelas Angkatan: Kelas ${options.angkatanFilter} (Semua Paralel)`);
  }
  if (options.kategoriFilter && options.kategoriFilter !== 'ALL') {
    filterParts.push(`Kategori: ${options.kategoriFilter}`);
  }
  if (options.statusFilter && options.statusFilter !== 'ALL') {
    filterParts.push(`Status: ${options.statusFilter}`);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(filterParts.join(' · '), pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  // Breakdown summary strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, cursorY, contentWidth, 9.5, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total Kasus: ${breakdown.total}   |   Ringan: ${breakdown.ringan}   |   Sedang: ${breakdown.sedang}   |   Berat: ${breakdown.berat}   |   Selesai: ${breakdown.selesai}   |   Proses: ${breakdown.proses}   |   Belum: ${breakdown.belum}`,
    pageWidth / 2,
    cursorY + 6,
    { align: 'center' },
  );
  cursorY += 12.5;

  // Data Table (182mm total width)
  const tableRows = records.map((item, idx) => [
    String(idx + 1),
    formatShortSlashDate(item.tanggal),
    item.studentSnapshot.nama || '-',
    item.studentSnapshot.kelas || '-',
    item.kategori,
    item.jenisPelanggaran,
    item.keterangan || '-',
    item.status,
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [
      ['No', 'Tanggal', 'Nama Siswa', 'Kelas', 'Kategori', 'Jenis Pelanggaran', 'Keterangan', 'Status'],
    ],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 20 },
      2: { cellWidth: 32 },
      3: { cellWidth: 14 },
      4: { cellWidth: 17 },
      5: { cellWidth: 36 },
      6: { cellWidth: 31 },
      7: { cellWidth: 23 },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  let footerY = (lastTable?.finalY ?? cursorY + 20) + 12;
  if (footerY + 34 > pageHeight - 14) {
    doc.addPage();
    footerY = 20;
  }

  // Two-column signature block matching Print View
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);

  const leftX = marginX + 6;
  const rightX = pageWidth - marginX - 62;

  async function drawOptionalSignature(dataUrl: string | undefined, x: number, topY: number) {
    if (!dataUrl) return;
    try {
      const dims = await loadImageDimensions(dataUrl);
      const maxW = 36;
      const maxH = 14;
      const ratio = dims.height / dims.width;
      let drawW = maxW;
      let drawH = drawW * ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH / ratio;
      }
      doc.addImage(
        dataUrl,
        getImageFormat(dataUrl),
        x,
        topY + (maxH - drawH) / 2,
        drawW,
        drawH,
      );
    } catch {
      // ignore invalid signature image
    }
  }

  doc.text('Mengetahui,', leftX, footerY);
  doc.text('Kepala Madrasah', leftX, footerY + 5);
  await drawOptionalSignature(options.ttdKepala, leftX, footerY + 6.5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaKepala || '......................', leftX, footerY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkKepala || '-'}`, leftX, footerY + 28.5);

  doc.setFontSize(9);
  doc.text(todayTitimangsa(options.kotaTitimangsa || 'Garut'), rightX, footerY);
  doc.text('Koordinator BP/BK', rightX, footerY + 5);
  await drawOptionalSignature(options.ttdBpBk, rightX, footerY + 6.5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaBpBk || '......................', rightX, footerY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkBpBk || '-'}`, rightX, footerY + 28.5);

  const safeSlug = (options.appName || 'SantosaCare').replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Laporan-BPBK-${safeSlug}-${todayYmd()}.pdf`);
}
