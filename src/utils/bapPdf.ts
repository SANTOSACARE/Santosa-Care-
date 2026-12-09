import { jsPDF } from 'jspdf';
import type { SchoolProfile, StandaloneBapRecord, ViolationRecord } from '../types.ts';
import { formatHariTanggalLengkap, todayYmd } from './dateFormat.ts';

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

export async function exportBapPdf(
  record: ViolationRecord,
  schoolProfile: SchoolProfile,
  handlingTeacher: { nama: string; nuptk: string },
  signatureDataUrl: string,
  nomorSurat?: string,
  options?: {
    waliKelasTeacher?: { nama: string; nuptk: string };
    waliKelasSignatureDataUrl?: string;
    hideBpBk?: boolean;
    hideWaliKelas?: boolean;
  },
): Promise<void> {
  const hideBpBk = Boolean(options?.hideBpBk);
  const hideWaliKelas = Boolean(options?.hideWaliKelas);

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
      (schoolProfile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA').toUpperCase(),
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
  const titleText = 'BERITA ACARA PERJANJIAN';
  doc.text(titleText, pageWidth / 2, cursorY, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.4);
  doc.line((pageWidth - titleWidth) / 2, cursorY + 1, (pageWidth + titleWidth) / 2, cursorY + 1);
  if (nomorSurat && nomorSurat.trim()) {
    cursorY += 5.5;
    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Nomor : ${nomorSurat.trim()}`, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 7.5;
  } else {
    cursorY += 10;
  }

  // Opening paragraph
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  const opening = `Pada Hari/Tanggal ini ${formatHariTanggalLengkap(record.tanggal)} pukul ${record.jam} telah dilakukan penanganan terhadap:`;
  const openingLines = doc.splitTextToSize(opening, contentWidth);
  doc.text(openingLines, marginX, cursorY);
  cursorY += openingLines.length * 5.5 + 3;

  // Identity rows
  const identityRows: Array<[string, string]> = [
    ['NAMA', record.studentSnapshot.nama || '-'],
    ['KELAS', record.studentSnapshot.kelas || '-'],
    ['AYAH', record.studentSnapshot.ayah || '-'],
    ['IBU', record.studentSnapshot.ibu || '-'],
    ['ALAMAT', record.studentSnapshot.alamat || '-'],
  ];

  const labelWidth = 34;
  const colonX = marginX + labelWidth;
  const valueX = colonX + 4;
  const valueWidth = pageWidth - marginX - valueX;

  for (const [label, value] of identityRows) {
    doc.setFont('times', 'bold');
    doc.text(label, marginX, cursorY);
    doc.setFont('times', 'normal');
    doc.text(':', colonX, cursorY);
    if (label === 'NAMA') {
      doc.setFont('times', 'bold');
    }
    const wrapped = doc.splitTextToSize(value, valueWidth);
    doc.text(wrapped, valueX, cursorY);
    cursorY += Math.max(1, wrapped.length) * 5.5 + 1;
  }
  cursorY += 4;

  // Body paragraphs
  doc.setFont('times', 'normal');
  const violationDetail = `Yang bersangkutan telah melakukan pelanggaran terhadap tata tertib sekolah berupa: ${record.jenisPelanggaran} (${record.kategori})${record.keterangan ? ` yaitu ${record.keterangan}` : ''}.`;
  const p2Lines = doc.splitTextToSize(violationDetail, contentWidth);
  doc.text(p2Lines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += p2Lines.length * 5.5 + 3.5;

  const p3 =
    'Pelanggaran tersebut telah ditindaklanjuti dan ditangani oleh pihak Guru sesuai dengan ketentuan yang berlaku. Setelah dilakukan pembinaan, permasalahan tersebut dinyatakan telah selesai ditangani dan siswa yang bersangkutan telah diberikan arahan untuk tidak mengulangi pelanggaran di kemudian hari.';
  const p3Lines = doc.splitTextToSize(p3, contentWidth);
  doc.text(p3Lines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += p3Lines.length * 5.5 + 3.5;

  const p4 =
    'Demikian berita acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';
  const p4Lines = doc.splitTextToSize(p4, contentWidth);
  doc.text(p4Lines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += p4Lines.length * 5.5 + 10;

  // Signature block (BP/BK & Wali Kelas with hide flags)
  interface PdfSignerSlot {
    roleLabel: string;
    nama: string;
    subLabel?: string;
    sigDataUrl?: string;
  }
  const perjSigners: PdfSignerSlot[] = [];
  if (!hideWaliKelas) {
    const wkNama = options?.waliKelasTeacher?.nama || handlingTeacher.nama || '-';
    const wkNuptk = options?.waliKelasTeacher?.nuptk ?? handlingTeacher.nuptk;
    perjSigners.push({
      roleLabel: 'Wali Kelas,',
      nama: wkNama,
      subLabel: wkNuptk ? `NUPTK. ${wkNuptk}` : undefined,
      sigDataUrl: options?.waliKelasSignatureDataUrl || signatureDataUrl,
    });
  }
  if (!hideBpBk) {
    const bpbkNama = schoolProfile.namaBpBk || handlingTeacher.nama || '-';
    const bpbkNuptk = schoolProfile.nuptkBpBk || handlingTeacher.nuptk;
    perjSigners.push({
      roleLabel: 'Guru BP/BK,',
      nama: bpbkNama,
      subLabel: bpbkNuptk ? `NUPTK. ${bpbkNuptk}` : undefined,
      sigDataUrl: signatureDataUrl,
    });
  }

  if (perjSigners.length > 0) {
    if (cursorY + 48 > pageHeight - 16) {
      doc.addPage();
      cursorY = 20;
    }

    const slotsX =
      perjSigners.length === 1
        ? [pageWidth - marginX - 64]
        : [marginX + 6, pageWidth - marginX - 64];

    for (let i = 0; i < perjSigners.length; i++) {
      const slot = perjSigners[i];
      const sx = slotsX[i];
      doc.setFont('times', 'normal');
      doc.setFontSize(11);
      doc.text(slot.roleLabel, sx, cursorY);

      if (slot.sigDataUrl) {
        try {
          const dims = await loadImageDimensions(slot.sigDataUrl);
          const maxSigW = 48;
          const maxSigH = 20;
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
            cursorY + 3,
            sigW,
            sigH,
          );
        } catch {
          // ignore invalid optional signature
        }
      }

      const nameY = cursorY + 26;
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text(slot.nama, sx, nameY);
      const nw = doc.getTextWidth(slot.nama);
      doc.setLineWidth(0.35);
      doc.line(sx, nameY + 0.8, sx + nw, nameY + 0.8);

      if (slot.subLabel) {
        doc.setFont('times', 'normal');
        doc.setFontSize(9.5);
        doc.text(slot.subLabel, sx, nameY + 5);
      }
    }
    cursorY += 32;
  }

  // Optional Photo Attachment
  if (record.fotoDataUrl) {
    cursorY += 12;
    if (cursorY + 55 > pageHeight - 16) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 6;

    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.text('Lampiran Foto Dokumentasi:', marginX, cursorY);
    cursorY += 4;

    try {
      const dims = await loadImageDimensions(record.fotoDataUrl);
      const maxImgW = 85;
      const maxImgH = 52;
      const ratio = dims.height / dims.width;
      let imgW = maxImgW;
      let imgH = imgW * ratio;
      if (imgH > maxImgH) {
        imgH = maxImgH;
        imgW = imgH / ratio;
      }
      doc.addImage(
        record.fotoDataUrl,
        getImageFormat(record.fotoDataUrl),
        marginX,
        cursorY,
        imgW,
        imgH,
      );
    } catch {
      // Ignore broken optional photo attachment
    }
  }

  const safeName = (record.studentSnapshot.nama || 'Siswa')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`Berita-Acara-Perjanjian-${safeName || 'Siswa'}-${record.tanggal}.pdf`);
}

export async function exportStandaloneBapPdf(
  record: StandaloneBapRecord,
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
  const titleText = 'BERITA ACARA PEMERIKSAAN (BAP)';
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
  const opening = `Pada hari ini ${formatHariTanggalLengkap(record.tanggal)}, bertempat di ${record.tempat || 'MT Tonjongsari'}, pukul ${record.waktu || '08:00'} WIB, telah dilakukan pemeriksaan/pembinaan BP/BK terhadap peserta didik berikut:`;
  const openingLines = doc.splitTextToSize(opening, contentWidth);
  doc.text(openingLines, marginX, cursorY);
  cursorY += openingLines.length * 5.5 + 4;

  // Identity & BAP rows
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

  // Keterangan BAP Box/Section
  doc.setFont('times', 'bold');
  doc.text('Keterangan BAP :', marginX, cursorY);
  cursorY += 5.5;
  doc.setFont('times', 'normal');
  const ketLines = doc.splitTextToSize(record.keterangan || '-', contentWidth);
  doc.text(ketLines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += Math.max(1, ketLines.length) * 5.5 + 5;

  const closingText =
    'Demikian Berita Acara Pemeriksaan (BAP) ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';
  const closingLines = doc.splitTextToSize(closingText, contentWidth);
  doc.text(closingLines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += closingLines.length * 5.5 + 10;

  if (cursorY + 48 > pageHeight - 16) {
    doc.addPage();
    cursorY = 20;
  }

  interface StandaloneSignerSlot {
    roleLabel: string;
    nama: string;
    subLabel?: string;
    sigDataUrl?: string;
    showDateAbove?: boolean;
  }

  const slots: StandaloneSignerSlot[] = [
    {
      roleLabel: 'Yang Membuat Keterangan,',
      nama: record.nama || '......................',
      subLabel: record.kelas && record.kelas !== '-' ? `Kelas ${record.kelas}` : undefined,
      sigDataUrl: record.makerSignatureDataUrl,
    },
  ];

  if (!record.hideWaliKelas && (record.waliKelasName || !record.hideWaliKelas)) {
    // Only add Wali Kelas if explicitly unhidden AND either record has hideWaliKelas defined or waliKelasName exists
    if (record.hideWaliKelas === false || Boolean(record.waliKelasName)) {
      slots.push({
        roleLabel: 'Wali Kelas,',
        nama: record.waliKelasName || '......................',
        subLabel: record.waliKelasNuptk ? `NUPTK. ${record.waliKelasNuptk}` : undefined,
        sigDataUrl: record.waliKelasSignatureDataUrl,
      });
    }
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
        // ignore invalid optional signature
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
  doc.save(`Berita-Acara-Pemeriksaan-${safeName || 'Siswa'}-${record.tanggal || todayYmd()}.pdf`);
}
