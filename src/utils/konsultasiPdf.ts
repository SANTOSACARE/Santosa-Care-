import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppSettings, ConsultationRecord, SchoolProfile } from '../types.ts';
import {
  formatHariTanggalLengkap,
  formatShortSlashDate,
  todayTitimangsa,
  todayYmd,
} from './dateFormat.ts';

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

export async function exportConsultationPdf(
  record: ConsultationRecord,
  schoolProfile: SchoolProfile,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;
  let cursorY = 14;

  // Kop Sekolah / Header
  if (schoolProfile.kopSekolahDataUrl) {
    try {
      const dims = await loadImageDimensions(schoolProfile.kopSekolahDataUrl);
      const ratio = dims.height / dims.width;
      let drawW = contentWidth;
      let drawH = drawW * ratio;
      if (drawH > 34) {
        drawH = 34;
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
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      cursorY += 8;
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
    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text('KEMENTERIAN AGAMA / LEMBAGA PENDIDIKAN', pageWidth / 2, cursorY + 4, {
      align: 'center',
    });

    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(0, 0, 0);
    doc.text(
      (schoolProfile.namaMadrasah || 'MT TONJONGSARI').toUpperCase(),
      pageWidth / 2,
      cursorY + 10,
      { align: 'center' },
    );

    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.text('Bimbingan Penyuluhan / Bimbingan Konseling (BP/BK)', pageWidth / 2, cursorY + 15, {
      align: 'center',
    });

    cursorY += 19;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.7);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    doc.setLineWidth(0.25);
    doc.line(marginX, cursorY + 1, pageWidth - marginX, cursorY + 1);
    cursorY += 9;
  }

  // Title
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(0, 0, 0);
  const titleText = 'BERITA ACARA KONSULTASI SISWA';
  doc.text(titleText, pageWidth / 2, cursorY, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.4);
  doc.line((pageWidth - titleWidth) / 2, cursorY + 1, (pageWidth + titleWidth) / 2, cursorY + 1);
  if (record.nomorSurat) {
    cursorY += 5.5;
    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Nomor : ${record.nomorSurat}`, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 8;
  } else {
    cursorY += 10;
  }

  // Opening paragraph
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  const opening = `Pada hari ini ${formatHariTanggalLengkap(record.tanggal)}, bertempat di ${record.tempat || 'MT Tonjongsari'}, pukul ${record.waktu || '08:00'} WIB, telah dilaksanakan layanan konsultasi / bimbingan konseling siswa terhadap peserta didik berikut:`;
  const openingLines = doc.splitTextToSize(opening, contentWidth);
  doc.text(openingLines, marginX, cursorY);
  cursorY += openingLines.length * 5.5 + 4;

  const identityRows: Array<[string, string]> = [
    ['Hari / Tanggal', formatHariTanggalLengkap(record.tanggal)],
    ['Tempat', record.tempat || 'MT Tonjongsari'],
    ['Waktu', `${record.waktu || '08:00'} WIB`],
    ['Nama Siswa', record.nama || '-'],
    ['Kelas', record.kelas || '-'],
    ['Nama Ayah', record.ayah || '-'],
    ['Nama Ibu', record.ibu || '-'],
    ['Alamat', record.alamat || '-'],
  ];

  const labelWidth = 38;
  const colonX = marginX + labelWidth;
  const valueX = colonX + 4;
  const valueWidth = pageWidth - marginX - valueX;

  for (const [label, value] of identityRows) {
    doc.setFont('times', 'bold');
    doc.text(label, marginX, cursorY);
    doc.setFont('times', 'normal');
    doc.text(':', colonX, cursorY);
    if (label === 'Nama Siswa') {
      doc.setFont('times', 'bold');
    }
    const wrapped = doc.splitTextToSize(value, valueWidth);
    doc.text(wrapped, valueX, cursorY);
    cursorY += Math.max(1, wrapped.length) * 5.5 + 1.2;
  }
  cursorY += 4;

  // Keterangan Konsultasi
  doc.setFont('times', 'bold');
  doc.text('Keterangan / Hasil Konsultasi :', marginX, cursorY);
  cursorY += 5.5;
  doc.setFont('times', 'normal');
  const ketLines = doc.splitTextToSize(record.keterangan || '-', contentWidth);
  for (const line of ketLines) {
    if (cursorY > pageHeight - 58) {
      doc.addPage();
      cursorY = 20;
    }
    doc.text(line, marginX, cursorY);
    cursorY += 5.2;
  }
  cursorY += 5;

  const closingText =
    'Demikian Berita Acara Konsultasi Siswa ini dibuat sebagai dokumentasi layanan bimbingan dan konseling (bukan merupakan catatan pelanggaran siswa) untuk dipergunakan sebagaimana mestinya.';
  const closingLines = doc.splitTextToSize(closingText, contentWidth);
  doc.text(closingLines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += closingLines.length * 5.5 + 10;

  if (cursorY + 48 > pageHeight - 16) {
    doc.addPage();
    cursorY = 20;
  }

  interface SignerSlot {
    roleLabel: string;
    nama: string;
    subLabel?: string;
    sigDataUrl?: string;
    showDateAbove?: boolean;
  }

  const slots: SignerSlot[] = [
    {
      roleLabel: 'Yang Membuat Keterangan,',
      nama: record.nama || '......................',
      subLabel: record.kelas && record.kelas !== '-' ? `Kelas ${record.kelas}` : undefined,
      sigDataUrl: record.makerSignatureDataUrl,
    },
  ];

  if (!record.hideWaliKelas && (record.hideWaliKelas === false || Boolean(record.waliKelasName))) {
    slots.push({
      roleLabel: 'Wali Kelas,',
      nama: record.waliKelasName || '......................',
      subLabel: record.waliKelasNuptk ? `NUPTK. ${record.waliKelasNuptk}` : undefined,
      sigDataUrl: record.waliKelasSignatureDataUrl,
    });
  }

  if (!record.hideBpBk) {
    const officerName = schoolProfile.namaBpBk || record.officerName || '......................';
    const nuptk = schoolProfile.nuptkBpBk || record.officerNuptk;
    slots.push({
      roleLabel: 'Guru BP/BK,',
      nama: officerName,
      subLabel: nuptk ? `NUPTK. ${nuptk}` : undefined,
      sigDataUrl: record.signatureDataUrl,
      showDateAbove: true,
    });
  } else {
    slots[slots.length - 1].showDateAbove = true;
  }

  const slotPositions =
    slots.length === 1
      ? [pageWidth - marginX - 66]
      : slots.length === 2
        ? [marginX + 6, pageWidth - marginX - 66]
        : [marginX, marginX + 58, marginX + 116];

  const sigImgY = cursorY + 8;
  const maxSigW = slots.length >= 3 ? 40 : 46;
  const maxSigH = 18;

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const sx = slotPositions[i];
    doc.setFont('times', 'normal');
    doc.setFontSize(slots.length >= 3 ? 9.5 : 10.5);

    if (slot.showDateAbove) {
      doc.text(
        `${record.tempat || 'MT Tonjongsari'}, ${formatHariTanggalLengkap(record.tanggal)}`,
        sx,
        cursorY,
      );
    }
    doc.text(slot.roleLabel, sx, cursorY + 5);

    if (slot.sigDataUrl) {
      try {
        const dims = await loadImageDimensions(slot.sigDataUrl);
        const ratio = dims.height / dims.width;
        let sigW = maxSigW;
        let sigH = sigW * ratio;
        if (sigH > maxSigH) {
          sigH = maxSigH;
          sigW = sigH / ratio;
        }
        doc.addImage(
          slot.sigDataUrl,
          getImageFormat(slot.sigDataUrl),
          sx,
          sigImgY,
          sigW,
          sigH,
        );
      } catch {
        // ignore invalid signature
      }
    }

    const nameY = sigImgY + 21;
    doc.setFont('times', 'bold');
    doc.setFontSize(slots.length >= 3 ? 9.5 : 10.5);
    doc.text(slot.nama, sx, nameY);
    const nw = doc.getTextWidth(slot.nama);
    doc.setLineWidth(0.35);
    doc.line(sx, nameY + 0.8, sx + nw, nameY + 0.8);

    if (slot.subLabel) {
      doc.setFont('times', 'normal');
      doc.setFontSize(slots.length >= 3 ? 8.5 : 9.5);
      doc.text(slot.subLabel, sx, nameY + 4.5);
    }
  }

  const safeName = (record.nama || 'Siswa')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`Konsultasi-Siswa-${safeName || 'Siswa'}-${record.tanggal || todayYmd()}.pdf`);
}

export async function exportConsultationRecapPdf(
  records: ConsultationRecord[],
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
    `REKAPAN KONSULTASI SISWA BP/BK — ${(schoolProfile.namaMadrasah || 'MTs Santosa').toUpperCase()}`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 5;

  const uniqueStudents = new Set(records.map((r) => r.studentId || r.nama)).size;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Total Sesi Konsultasi: ${records.length} Sesi · Jumlah Siswa Berkonsultasi: ${uniqueStudents} Siswa (Terpisah dari Data Pelanggaran)`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Tanggal & Waktu', 'Nomor Surat', 'Nama Siswa', 'Kelas', 'Tempat', 'Ringkasan Konsultasi']],
    body:
      records.length > 0
        ? records.map((item, idx) => [
            String(idx + 1),
            `${formatShortSlashDate(item.tanggal)}\n${item.waktu} WIB`,
            item.nomorSurat || '-',
            item.nama,
            item.kelas || '-',
            item.tempat || 'MT Tonjongsari',
            item.keterangan || '-',
          ])
        : [['-', '-', '-', 'Belum ada data konsultasi siswa', '-', '-', '-']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      cellPadding: 2.5,
      valign: 'top',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 28 },
      2: { cellWidth: 46 },
      3: { cellWidth: 42 },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 28 },
      6: { cellWidth: 97 },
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

  doc.save(`Rekapan-Konsultasi-Siswa-${todayYmd()}.pdf`);
}
