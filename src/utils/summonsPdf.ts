import { jsPDF } from 'jspdf';
import type { AppSettings, SchoolProfile, SummonsLetter } from '../types.ts';
import { formatHariTanggalSlash, todayYmd } from './dateFormat.ts';
import { formatOfficialNomorSurat } from './letterNumbering.ts';

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk PDF.'));
    img.src = dataUrl;
  });
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

export async function exportSummonsPdf(
  letter: SummonsLetter,
  schoolProfile: SchoolProfile,
  appSettings: Pick<AppSettings, 'defaultNomorPrefix'>,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  // Kop Madrasah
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
        y,
        drawW,
        drawH,
      );
      y += drawH + 3;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 8;
    } catch {
      y += 6;
    }
  } else {
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.text(
      (schoolProfile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA').toUpperCase(),
      pageWidth / 2,
      y + 5,
      { align: 'center' },
    );
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text('Unit Bimbingan Penyuluhan / Bimbingan Konseling (BP/BK)', pageWidth / 2, y + 10.5, {
      align: 'center',
    });
    y += 16;
    doc.setLineWidth(0.6);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 8;
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);

  const fullNomor = formatOfficialNomorSurat(letter.nomorSurat, appSettings.defaultNomorPrefix);
  const leftMetaY = y;
  doc.text('Nomor', marginX, y);
  doc.text(`: ${fullNomor}`, marginX + 18, y);
  y += 5.5;
  doc.text('Lam', marginX, y);
  doc.text(': -', marginX + 18, y);
  y += 5.5;
  doc.text('Hal', marginX, y);
  doc.setFont('times', 'bold');
  doc.text(`: ${letter.judulSurat || 'Pemanggilan Orang Tua Siswa'}`, marginX + 18, y);

  // Recipient on the right
  const rightColX = marginX + 102;
  doc.setFont('times', 'normal');
  doc.text('Kepada Yth.', rightColX, leftMetaY);
  doc.text('Bapak/Ibu Orang Tua / Wali Siswa/i', rightColX, leftMetaY + 5.5);
  doc.setFont('times', 'bold');
  doc.text(letter.studentName || '-', rightColX, leftMetaY + 11);
  doc.setFont('times', 'normal');
  doc.text('Di Tempat', rightColX, leftMetaY + 16.5);

  y = leftMetaY + 26;
  doc.setFont('times', 'italic');
  doc.text('Assalamualaikum Wr. Wb.', marginX, y);
  y += 8;

  doc.setFont('times', 'normal');
  const intro = `${letter.jenisPermasalahan}, maka kami mengharap kehadiran Bapak/Ibu pada :`;
  const introLines = doc.splitTextToSize(intro, contentWidth) as string[];
  doc.text(introLines, marginX, y);
  y += introLines.length * 5.2 + 5;

  const indentX = marginX + 10;
  doc.text('Hari / Tanggal', indentX, y);
  doc.setFont('times', 'bold');
  doc.text(`: ${formatHariTanggalSlash(letter.waktuPemanggilan)}`, indentX + 34, y);
  y += 6;
  doc.setFont('times', 'normal');
  doc.text('Pukul', indentX, y);
  doc.text(`: ${letter.pukul} s.d. Selesai`, indentX + 34, y);
  y += 6;
  doc.text('Tempat', indentX, y);
  doc.text(`: ${letter.tempat}`, indentX + 34, y);
  y += 10;

  const closing1 = doc.splitTextToSize(
    'Mengingat pentingnya acara tersebut, kami sangat mengharapkan kehadiran Bapak/Ibu Orang Tua/Wali sesuai jadwal yang telah ditentukan tersebut.',
    contentWidth,
  ) as string[];
  doc.text(closing1, marginX, y);
  y += closing1.length * 5.2 + 4;

  const closing2 = doc.splitTextToSize(
    'Demikian surat ini kami sampaikan, atas segala perhatian kami ucapkan terima kasih.',
    contentWidth,
  ) as string[];
  doc.text(closing2, marginX, y);
  y += closing2.length * 5.2 + 5;

  doc.setFont('times', 'italic');
  doc.text('Wassalamu’alaikum Wr. Wb.', marginX, y);
  y += 14;

  // Signatures row: Wakamad Kesiswaan & Wali Kelas
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  const leftSigX = marginX + 2;
  const rightSigX = marginX + 105;

  doc.text('Wakamad Kesiswaan,', leftSigX, y + 5);
  doc.text(letter.titimangsaSurat || '', rightSigX, y);
  doc.text('Wali Kelas', rightSigX, y + 5);

  doc.setFont('times', 'bold');
  const kesiswaanName = schoolProfile.namaKesiswaan || '......................';
  doc.text(kesiswaanName, leftSigX, y + 25);
  doc.line(leftSigX, y + 26, leftSigX + doc.getTextWidth(kesiswaanName), y + 26);

  const waliName = letter.waliKelasName || '......................';
  doc.text(waliName, rightSigX, y + 25);
  doc.line(rightSigX, y + 26, rightSigX + doc.getTextWidth(waliName), y + 26);

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkKesiswaan || '-'}`, leftSigX, y + 30.5);
  if (letter.studentClass && letter.studentClass !== '-') {
    doc.text(`Wali Kelas ${letter.studentClass}`, rightSigX, y + 30.5);
  }

  // Kepala Madrasah centered
  const kepalaY = y + 40;
  doc.setFontSize(10.5);
  doc.text('Mengetahui;', pageWidth / 2, kepalaY, { align: 'center' });
  doc.text('Kepala Madrasah', pageWidth / 2, kepalaY + 5, { align: 'center' });

  if (schoolProfile.stempelTtdDataUrl) {
    try {
      const dims = await loadImageDimensions(schoolProfile.stempelTtdDataUrl);
      const maxW = 42;
      const maxH = 18;
      const ratio = dims.height / dims.width;
      let drawW = maxW;
      let drawH = drawW * ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH / ratio;
      }
      doc.addImage(
        schoolProfile.stempelTtdDataUrl,
        getImageFormat(schoolProfile.stempelTtdDataUrl),
        pageWidth / 2 - drawW / 2,
        kepalaY + 6.5,
        drawW,
        drawH,
      );
    } catch {
      // ignore invalid stamp
    }
  }

  doc.setFont('times', 'bold');
  const kepalaName = schoolProfile.namaKepala || '......................';
  doc.text(kepalaName, pageWidth / 2, kepalaY + 28, { align: 'center' });
  const kw = doc.getTextWidth(kepalaName);
  doc.line(pageWidth / 2 - kw / 2, kepalaY + 29, pageWidth / 2 + kw / 2, kepalaY + 29);

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkKepala || '-'}`, pageWidth / 2, kepalaY + 33.5, {
    align: 'center',
  });

  const slug = (letter.studentName || 'Siswa').replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Surat-Pemanggilan-${slug}-${todayYmd()}.pdf`);
}
