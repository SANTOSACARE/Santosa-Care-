import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { GuestAttendanceRecord, GuestSourceType, SchoolProfile } from '../types.ts';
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

function formatYangHadirLabel(item: GuestAttendanceRecord): string {
  if (item.yangHadir === 'Wali') {
    const waliName = item.namaWali || item.namaYangHadir || '';
    return waliName ? `Wali (${waliName})` : 'Wali';
  }
  if (item.yangHadir === 'Ayah') {
    const ayahName = item.namaYangHadir || item.ayah || '';
    return ayahName && ayahName !== '-' ? `Ayah (${ayahName})` : 'Ayah';
  }
  if (item.yangHadir === 'Ibu') {
    const ibuName = item.namaYangHadir || item.ibu || '';
    return ibuName && ibuName !== '-' ? `Ibu (${ibuName})` : 'Ibu';
  }
  return item.pekerjaan || '-';
}

function formatOrangTuaLabel(item: GuestAttendanceRecord): string {
  if (item.ayah !== undefined || item.ibu !== undefined) {
    return `Ayah: ${item.ayah || '-'}\nIbu: ${item.ibu || '-'}`;
  }
  return '-';
}

export async function exportGuestAttendancePdf(
  records: GuestAttendanceRecord[],
  schoolProfile: SchoolProfile,
  category: GuestSourceType,
  dateFrom?: string,
  dateTo?: string,
  kotaTitimangsa = 'Garut',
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
  const titleText =
    category === 'siswa'
      ? 'DAFTAR HADIR TAMU BP/BK — KATEGORI SISWA'
      : 'DAFTAR HADIR TAMU BP/BK — SELAIN SISWA (ORANG TUA / WALI)';
  doc.text(titleText, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const periodLabel =
    dateFrom || dateTo
      ? `Periode: ${dateFrom ? formatShortSlashDate(dateFrom) : 'Awal'} s.d. ${dateTo ? formatShortSlashDate(dateTo) : 'Sekarang'}`
      : schoolProfile.namaMadrasah || 'SANTOSA CARE+';
  doc.text(periodLabel, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  // Rekapitulasi summary box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, cursorY, contentWidth, 9, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);

  if (category === 'siswa') {
    const uniqueStudents = new Set(records.map((r) => r.studentId || r.nama)).size;
    const withFollowUp = records.filter(
      (r) => (r.tindakLanjut || '').trim() !== '' && r.tindakLanjut !== '-',
    ).length;
    doc.text(
      `Rekapitulasi Siswa:   Total Hadir: ${records.length}   |   Siswa Unik: ${uniqueStudents}   |   Sudah Ada Tindak Lanjut: ${withFollowUp}`,
      marginX + 3,
      cursorY + 5.7,
    );
  } else {
    const ayahCount = records.filter((r) => r.yangHadir === 'Ayah').length;
    const ibuCount = records.filter((r) => r.yangHadir === 'Ibu').length;
    const waliCount = records.filter((r) => r.yangHadir === 'Wali').length;
    doc.text(
      `Rekapitulasi Selain Siswa:   Total Hadir: ${records.length}   |   Ayah: ${ayahCount}   |   Ibu: ${ibuCount}   |   Wali: ${waliCount}`,
      marginX + 3,
      cursorY + 5.7,
    );
  }
  cursorY += 12;

  if (category === 'siswa') {
    const tableRows = records.map((item, idx) => [
      String(idx + 1),
      formatShortSlashDate(item.tanggal),
      item.waktu,
      item.nama,
      item.kelas || '-',
      item.tujuan,
      item.tindakLanjut || '-',
      '',
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [
        ['No', 'Tgl', 'Waktu', 'Nama Siswa', 'Kelas', 'Keperluan', 'Tindak Lanjut', 'Tanda Tangan'],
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
        2: { cellWidth: 14 },
        3: { cellWidth: 34 },
        4: { cellWidth: 15 },
        5: { cellWidth: 32 },
        6: { cellWidth: 32 },
        7: { cellWidth: 26, minCellHeight: 14, halign: 'center' },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 7) {
          const record = records[data.row.index];
          if (record?.signatureDataUrl) {
            try {
              const pad = 1.5;
              doc.addImage(
                record.signatureDataUrl,
                'PNG',
                data.cell.x + pad,
                data.cell.y + pad,
                data.cell.width - pad * 2,
                data.cell.height - pad * 2,
              );
            } catch {
              // Skip invalid signature frame
            }
          }
        }
      },
    });
  } else {
    const tableRows = records.map((item, idx) => [
      String(idx + 1),
      formatShortSlashDate(item.tanggal),
      item.waktu,
      item.nama,
      item.kelas || '-',
      formatOrangTuaLabel(item),
      formatYangHadirLabel(item),
      item.tujuan,
      '',
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'No',
          'Tgl',
          'Waktu',
          'Nama Siswa',
          'Kelas',
          'Orang Tua (Ayah & Ibu)',
          'Yang Hadir',
          'Keperluan',
          'Tanda Tangan',
        ],
      ],
      body: tableRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        valign: 'middle',
        cellPadding: 1.8,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'left',
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 19 },
        2: { cellWidth: 13 },
        3: { cellWidth: 28 },
        4: { cellWidth: 13 },
        5: { cellWidth: 30 },
        6: { cellWidth: 24 },
        7: { cellWidth: 24 },
        8: { cellWidth: 22, minCellHeight: 14, halign: 'center' },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 8) {
          const record = records[data.row.index];
          if (record?.signatureDataUrl) {
            try {
              const pad = 1.2;
              doc.addImage(
                record.signatureDataUrl,
                'PNG',
                data.cell.x + pad,
                data.cell.y + pad,
                data.cell.width - pad * 2,
                data.cell.height - pad * 2,
              );
            } catch {
              // Skip invalid signature frame
            }
          }
        }
      },
    });
  }

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  let footerY = (lastTable?.finalY ?? cursorY + 20) + 10;
  if (footerY + 32 > pageHeight - 12) {
    doc.addPage();
    footerY = 20;
  }

  const signX = pageWidth - marginX - 58;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(todayTitimangsa(kotaTitimangsa || 'Garut'), signX, footerY);
  doc.text('Koordinator BP/BK,', signX, footerY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaBpBk || '......................', signX, footerY + 23);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkBpBk || '-'}`, signX, footerY + 27.5);

  const suffix = category === 'siswa' ? 'Siswa' : 'Selain-Siswa';
  doc.save(`Daftar-Hadir-Tamu-${suffix}-${todayYmd()}.pdf`);
}
