import { jsPDF } from 'jspdf';
import type { SchoolProfile, ViolationCategory, ViolationRecord } from '../types.ts';
import { formatShortSlashDate, todayYmd } from './dateFormat.ts';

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

export interface SpSignatures {
  ttdOrangTua?: string;
  ttdSiswa?: string;
  ttdBpBk?: string;
  ttdWaliKelas?: string;
  ttdWakamadKesiswaan?: string;
  ttdKepalaSekolah?: string;
}

export interface PerjanjianPdfData {
  studentName: string;
  studentClass: string;
  nisn: string;
  ayahName: string;
  ibuName: string;
  parentSignerName?: string;
  address: string;
  noHp?: string;
  waliKelasName: string;
  waliKelasNuptk?: string;
  category: ViolationCategory;
  spLevel: 'SP 1' | 'SP 2' | 'SP 3';
  violationCount: number;
  violations: ViolationRecord[];
  noSuratFormatted: string;
  titimangsa: string;
  useEmaterai?: boolean;
  emateraiUrl?: string;
  emateraiImageDataUrl?: string;
  signatures: SpSignatures;
}

function getSafeHttpUrl(raw?: string): string {
  const candidate = (raw || '').trim() || 'https://e-materai.co.id';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback to default official portal
  }
  return 'https://e-materai.co.id/';
}

async function drawSignatureSlot(
  doc: jsPDF,
  opts: {
    centerX: number;
    topY: number;
    topLine?: string;
    roleLine: string;
    nameLine: string;
    nuptkLine?: string;
    signatureDataUrl?: string;
    ematerai?: {
      enabled: boolean;
      url: string;
      imageDataUrl?: string;
    };
  },
): Promise<void> {
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  if (opts.topLine) {
    doc.text(opts.topLine, opts.centerX, opts.topY, { align: 'center' });
  }
  doc.text(opts.roleLine, opts.centerX, opts.topY + 4.5, { align: 'center' });

  const sigBoxTop = opts.topY + 6.5;
  const sigBoxHeight = 16;

  if (opts.ematerai?.enabled) {
    const stampW = 13;
    const stampH = 13;
    const stampX = opts.centerX - 22;
    const stampY = sigBoxTop + 1.5;

    if (opts.ematerai.imageDataUrl) {
      try {
        doc.addImage(
          opts.ematerai.imageDataUrl,
          getImageFormat(opts.ematerai.imageDataUrl),
          stampX,
          stampY,
          stampW,
          stampH,
        );
      } catch {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.25);
        doc.rect(stampX, stampY, stampW, stampH);
      }
    } else {
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.25);
      doc.rect(stampX, stampY, stampW, stampH);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(15, 118, 110);
      doc.text('e-MATERAI', stampX + stampW / 2, stampY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(51, 65, 85);
      doc.text('Rp 10.000', stampX + stampW / 2, stampY + 8.5, { align: 'center' });
      doc.setTextColor(14, 116, 144);
      doc.text('LINK', stampX + stampW / 2, stampY + 11.5, { align: 'center' });
    }
    doc.link(stampX, stampY, stampW, stampH, { url: opts.ematerai.url });
  }

  if (opts.signatureDataUrl) {
    try {
      const dims = await loadImageDimensions(opts.signatureDataUrl);
      const maxW = opts.ematerai?.enabled ? 28 : 38;
      const maxH = 14;
      const ratio = dims.height / dims.width;
      let drawW = maxW;
      let drawH = drawW * ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH / ratio;
      }
      const sigCenterX = opts.ematerai?.enabled ? opts.centerX + 8 : opts.centerX;
      doc.addImage(
        opts.signatureDataUrl,
        getImageFormat(opts.signatureDataUrl),
        sigCenterX - drawW / 2,
        sigBoxTop + (sigBoxHeight - drawH) / 2,
        drawW,
        drawH,
      );
    } catch {
      // Skip invalid optional signature image
    }
  }

  const nameY = sigBoxTop + sigBoxHeight + 3.5;
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  const safeName = opts.nameLine || '( ........................ )';
  doc.text(safeName, opts.centerX, nameY, { align: 'center' });
  const nameW = doc.getTextWidth(safeName);
  doc.setLineWidth(0.3);
  doc.line(opts.centerX - nameW / 2, nameY + 0.8, opts.centerX + nameW / 2, nameY + 0.8);

  if (opts.nuptkLine) {
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.text(opts.nuptkLine, opts.centerX, nameY + 4.5, { align: 'center' });
  } else if (opts.ematerai?.enabled) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 118, 110);
    const linkLabel = 'e-Materai Online (Klik)';
    doc.text(linkLabel, opts.centerX, nameY + 4.3, { align: 'center' });
    const lw = doc.getTextWidth(linkLabel);
    doc.link(opts.centerX - lw / 2, nameY + 1.5, lw, 4, { url: opts.ematerai.url });
    doc.setTextColor(0, 0, 0);
  }
}

export async function exportPerjanjianPdf(
  data: PerjanjianPdfData,
  schoolProfile: SchoolProfile,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;
  let cursorY = 14;

  // Kop Sekolah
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
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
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
    cursorY += 8;
  }

  const isBerat = data.category === 'Berat';
  const isSp3Penyerahan = data.spLevel === 'SP 3';
  const useSixSignatures = data.spLevel === 'SP 3' || isBerat;
  const madrasahName = schoolProfile.namaMadrasah || 'Madrasah Tsanawiyah Santosa';

  // Titles matching attached SP1 / SP2 / SP3 (Surat Penyerahan Siswa ke Orang Tua) templates
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text(
    isSp3Penyerahan
      ? 'SURAT PENYERAHAN SISWA KEPADA ORANG TUA'
      : 'SURAT PERJANJIAN SISWA',
    pageWidth / 2,
    cursorY,
    { align: 'center' },
  );
  cursorY += 5.5;

  const spSubtitle = isSp3Penyerahan
    ? isBerat
      ? 'SURAT PERINGATAN KETIGA (SP 3) — PELANGGARAN BERAT'
      : 'SURAT PERINGATAN KETIGA (SP 3)'
    : isBerat && data.spLevel === 'SP 1'
      ? 'SURAT PERINGATAN PERTAMA (SP 1) — PELANGGARAN BERAT'
      : data.spLevel === 'SP 1'
        ? 'SURAT PERINGATAN PERTAMA (SP 1)'
        : 'SURAT PERINGATAN KEDUA (SP 2)';
  doc.text(spSubtitle, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Nomor: ${data.noSuratFormatted}`, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 8.5;

  // Identity
  doc.setFontSize(11);
  if (isSp3Penyerahan) {
    const baLead = `Pada hari ini, sesuai titimangsa ${data.titimangsa}, pihak ${madrasahName} telah melaksanakan pembinaan lanjutan dan menerbitkan Surat Penyerahan Siswa kepada Orang Tua bagi siswa yang bersangkutan:`;
    const baLeadLines = doc.splitTextToSize(baLead, contentWidth);
    doc.text(baLeadLines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
    cursorY += baLeadLines.length * 5.2 + 3;
  } else {
    doc.text('Yang bertandatangan dibawah ini:', marginX, cursorY);
    cursorY += 6.5;
  }

  const parentCombined = `${data.ayahName || '-'} / ${data.ibuName || '-'}`;
  const identityRows: Array<[string, string]> = [
    ['Nama', data.studentName || '-'],
    ['Kelas', data.studentClass || '-'],
    ['NISN', data.nisn || '-'],
    ['Nama Orang Tua', parentCombined],
    ['Alamat', data.address || '-'],
  ];
  if (useSixSignatures) {
    identityRows.push(['No Hp', data.noHp || '-']);
  }

  const colonX = marginX + 36;
  const valueX = colonX + 4;
  const valueWidth = pageWidth - marginX - valueX;

  for (const [label, value] of identityRows) {
    doc.setFont('times', 'normal');
    doc.text(label, marginX, cursorY);
    doc.text(':', colonX, cursorY);
    if (label === 'Nama') {
      doc.setFont('times', 'bold');
    }
    const wrapped = doc.splitTextToSize(value, valueWidth);
    doc.text(wrapped, valueX, cursorY);
    cursorY += Math.max(1, wrapped.length) * 5.2 + 0.8;
  }

  cursorY += 4;
  doc.setFont('times', 'normal');
  const introText = isSp3Penyerahan
    ? isBerat
      ? `Berdasarkan catatan pembinaan BP/BK, siswa tersebut di atas telah kembali mengulangi pelanggaran tata tertib sekolah kategori Berat setelah sebelumnya diberikan Surat Peringatan Pertama (SP1) (total ${data.violationCount} kali pelanggaran), dengan rincian sebagai berikut:`
      : `Berdasarkan catatan pembinaan BP/BK, siswa tersebut di atas telah melakukan pelanggaran tata tertib sekolah kategori ${data.category} melewati tahap Surat Peringatan Pertama (SP1) dan Surat Peringatan Kedua (SP2) (total ${data.violationCount} kali pelanggaran), dengan rincian sebagai berikut:`
    : `Berdasarkan catatan pembinaan BP/BK, saya telah melakukan pelanggaran tata tertib sekolah kategori ${data.category} sebanyak ${data.violationCount} kali sehingga diberikan status pembinaan ${data.spLevel.replace(' ', '')}, dengan rincian sebagai berikut:`;

  const introLines = doc.splitTextToSize(introText, contentWidth);
  doc.text(introLines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += introLines.length * 5.2 + 3;

  // Violation list
  const listed = data.violations.slice(0, 10);
  doc.setFontSize(10);
  for (let i = 0; i < listed.length; i += 1) {
    const v = listed[i];
    if (cursorY > pageHeight - 75) {
      doc.addPage();
      cursorY = 20;
    }
    const itemText = `${i + 1}. ${formatShortSlashDate(v.tanggal)} (${v.jam}) — ${v.jenisPelanggaran}${v.keterangan ? ` (${v.keterangan})` : ''}`;
    const itemLines = doc.splitTextToSize(itemText, contentWidth - 4);
    doc.text(itemLines, marginX + 4, cursorY);
    cursorY += itemLines.length * 4.7 + 0.8;
  }
  if (data.violations.length > 10) {
    doc.text(
      `... dan ${data.violations.length - 10} catatan pelanggaran lainnya.`,
      marginX + 4,
      cursorY,
    );
    cursorY += 5;
  }

  cursorY += 4;
  doc.setFontSize(11);
  const pledge1 = isSp3Penyerahan
    ? isBerat
      ? `Sehubungan dengan hal tersebut, sesuai ketentuan tata tertib ${madrasahName} (SP2 ditiadakan untuk pelanggaran kategori Berat), maka pembinaan dan pengawasan siswa tersebut selanjutnya diserahkan kembali secara resmi kepada Orang Tua/Wali Siswa melalui Surat Peringatan Ketiga (SP3) ini.`
      : `Sehubungan dengan hal tersebut, sesuai ketentuan tata tertib ${madrasahName}, maka pembinaan dan pengawasan siswa tersebut selanjutnya diserahkan kembali secara resmi kepada Orang Tua/Wali Siswa melalui Surat Peringatan Ketiga (SP3) ini.`
    : 'Dengan ini saya menyatakan berjanji secara sungguh-sungguh untuk memperbaiki sikap, mematuhi seluruh tata tertib sekolah, serta tidak mengulangi pelanggaran di kemudian hari.';
  const p1Lines = doc.splitTextToSize(pledge1, contentWidth);
  doc.text(p1Lines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += p1Lines.length * 5.2 + 2;

  const pledge2 = isSp3Penyerahan
    ? 'Demikian Surat Penyerahan Siswa kepada Orang Tua ini dibuat dengan sebenar-benarnya untuk diketahui dan dilaksanakan sebagaimana mestinya.'
    : isBerat && data.spLevel === 'SP 1'
      ? 'Apabila di kemudian hari saya kembali melakukan pelanggaran kategori Berat, saya bersedia langsung diberikan Surat Peringatan Ketiga (SP3) berupa Surat Penyerahan Siswa kepada Orang Tua (tanpa melalui SP2).'
      : data.spLevel === 'SP 1'
        ? 'Apabila di kemudian hari saya kembali melakukan pelanggaran, saya bersedia menerima pembinaan dan diberikan Surat Peringatan (SP2) yang sesuai ketentuan tata tertib sekolah yang berlaku.'
        : 'Apabila di kemudian hari saya kembali melakukan pelanggaran, saya bersedia menerima pembinaan dan diberikan Surat Peringatan (SP3) serta Surat Penyerahan Siswa kepada Orang Tua/Wali.';
  const p2Lines = doc.splitTextToSize(pledge2, contentWidth);

  const requiredSigHeight = useSixSignatures ? 76 : data.spLevel === 'SP 1' ? 42 : 76;
  if (cursorY + p2Lines.length * 5.2 + requiredSigHeight > pageHeight - 14) {
    doc.addPage();
    cursorY = 20;
  }

  doc.text(p2Lines, marginX, cursorY, { align: 'justify', maxWidth: contentWidth });
  cursorY += p2Lines.length * 5.2 + 10;

  // Signature grid positions
  const col1Center = marginX + 24;
  const col2Center = pageWidth / 2;
  const col3Center = pageWidth - marginX - 24;

  const bpBkName = schoolProfile.namaBpBk || '( ........................ )';
  const bpBkNuptk = schoolProfile.nuptkBpBk ? `NUPTK. ${schoolProfile.nuptkBpBk}` : undefined;
  const waliName = data.waliKelasName || '( ........................ )';
  const waliNuptk = data.waliKelasNuptk ? `NUPTK. ${data.waliKelasNuptk}` : undefined;
  const kesiswaanName = schoolProfile.namaKesiswaan || '( ........................ )';
  const kesiswaanNuptk = schoolProfile.nuptkKesiswaan
    ? `NUPTK. ${schoolProfile.nuptkKesiswaan}`
    : undefined;
  const kepalaName = schoolProfile.namaKepala || '( ........................ )';
  const kepalaNuptk = schoolProfile.nuptkKepala ? `NUPTK. ${schoolProfile.nuptkKepala}` : undefined;
  const parentDisplay =
    data.parentSignerName?.trim() ||
    [data.ayahName, data.ibuName].filter((v) => v && v !== '-').join(' / ') ||
    '( ........................ )';

  if (data.spLevel === 'SP 1' && !isBerat) {
    await drawSignatureSlot(doc, {
      centerX: col1Center,
      topY: cursorY,
      topLine: 'Mengetahui;',
      roleLine: 'Wali Kelas',
      nameLine: waliName,
      nuptkLine: waliNuptk,
      signatureDataUrl: data.signatures.ttdWaliKelas,
    });
    await drawSignatureSlot(doc, {
      centerX: col2Center,
      topY: cursorY,
      roleLine: 'Guru BP/BK',
      nameLine: bpBkName,
      nuptkLine: bpBkNuptk,
      signatureDataUrl: data.signatures.ttdBpBk,
    });
    await drawSignatureSlot(doc, {
      centerX: col3Center,
      topY: cursorY,
      topLine: data.titimangsa,
      roleLine: 'Yang Membuat Perjanjian,',
      nameLine: data.studentName,
      signatureDataUrl: data.signatures.ttdSiswa,
    });
  } else if (data.spLevel === 'SP 2' && !isBerat) {
    await drawSignatureSlot(doc, {
      centerX: col1Center,
      topY: cursorY,
      roleLine: 'Wali Kelas',
      nameLine: waliName,
      nuptkLine: waliNuptk,
      signatureDataUrl: data.signatures.ttdWaliKelas,
    });
    await drawSignatureSlot(doc, {
      centerX: col2Center,
      topY: cursorY,
      roleLine: 'Guru BP/BK',
      nameLine: bpBkName,
      nuptkLine: bpBkNuptk,
      signatureDataUrl: data.signatures.ttdBpBk,
    });
    await drawSignatureSlot(doc, {
      centerX: col3Center,
      topY: cursorY,
      topLine: data.titimangsa,
      roleLine: 'Yang Membuat Perjanjian,',
      nameLine: data.studentName,
      signatureDataUrl: data.signatures.ttdSiswa,
    });

    await drawSignatureSlot(doc, {
      centerX: col2Center,
      topY: cursorY + 34,
      topLine: 'Mengetahui;',
      roleLine: 'Wakamad Kesiswaan,',
      nameLine: kesiswaanName,
      nuptkLine: kesiswaanNuptk,
      signatureDataUrl: data.signatures.ttdWakamadKesiswaan,
    });
  } else {
    // 6-party signatories: SP 3 (all categories) and SP 1 Berat
    const emateraiEnabled = Boolean(data.spLevel === 'SP 3' && data.useEmaterai);
    await drawSignatureSlot(doc, {
      centerX: col1Center,
      topY: cursorY,
      roleLine: 'Orang Tua Siswa',
      nameLine: parentDisplay,
      signatureDataUrl: data.signatures.ttdOrangTua,
      ematerai: emateraiEnabled
        ? {
            enabled: true,
            url: getSafeHttpUrl(data.emateraiUrl),
            imageDataUrl: data.emateraiImageDataUrl,
          }
        : undefined,
    });
    await drawSignatureSlot(doc, {
      centerX: col2Center,
      topY: cursorY,
      roleLine: 'Guru BP/BK',
      nameLine: bpBkName,
      nuptkLine: bpBkNuptk,
      signatureDataUrl: data.signatures.ttdBpBk,
    });
    await drawSignatureSlot(doc, {
      centerX: col3Center,
      topY: cursorY,
      topLine: data.titimangsa,
      roleLine: isSp3Penyerahan ? 'Siswa / Yang Bersangkutan,' : 'Yang Membuat Perjanjian,',
      nameLine: data.studentName,
      signatureDataUrl: data.signatures.ttdSiswa,
    });

    const row2Y = cursorY + 34;
    await drawSignatureSlot(doc, {
      centerX: col1Center,
      topY: row2Y,
      topLine: 'Mengetahui;',
      roleLine: 'Kepala Madrasah,',
      nameLine: kepalaName,
      nuptkLine: kepalaNuptk,
      signatureDataUrl: data.signatures.ttdKepalaSekolah,
    });
    await drawSignatureSlot(doc, {
      centerX: col2Center,
      topY: row2Y,
      topLine: 'Mengetahui;',
      roleLine: 'Wakamad Kesiswaan,',
      nameLine: kesiswaanName,
      nuptkLine: kesiswaanNuptk,
      signatureDataUrl: data.signatures.ttdWakamadKesiswaan,
    });
    await drawSignatureSlot(doc, {
      centerX: col3Center,
      topY: row2Y,
      topLine: 'Mengetahui;',
      roleLine: 'Wali Kelas',
      nameLine: waliName,
      nuptkLine: waliNuptk,
      signatureDataUrl: data.signatures.ttdWaliKelas,
    });
  }

  const safeName = (data.studentName || 'Siswa')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const spTag = data.spLevel.replace(/\s+/g, '');
  doc.save(`File-${spTag}-${safeName}-${todayYmd()}.pdf`);
}
