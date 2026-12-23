function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeHeader(value) {
  return String(value || "")
    .replace(/\\/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function findHeaderIndex(headers, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const idx = headers.indexOf(candidates[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function findSheetByNameInsensitive(spreadsheet, targetName) {
  const target = String(targetName || "").trim().toLowerCase();
  const sheets = spreadsheet.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toLowerCase() === target) {
      return sheets[i];
    }
  }
  return null;
}

function parseNumericValue(value) {
  if (typeof value === "number") {
    return isFinite(value) ? value : 0;
  }
  const cleaned = String(value || "")
    .replace(/,/g, "")
    .replace(/%/g, "")
    .trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return isFinite(parsed) ? parsed : 0;
}

function readSummarySheet(spreadsheet, sheetName) {
  const sheet = findSheetByNameInsensitive(spreadsheet, sheetName);
  if (!sheet) {
    return {
      found: false,
      sheetName: "",
      records: [],
      ruangList: []
    };
  }

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return {
      found: true,
      sheetName: sheet.getName(),
      records: [],
      ruangList: []
    };
  }

  const headers = values[0].map(normalizeHeader);
  const negeriIdx = findHeaderIndex(headers, ["NEGERI"]);
  const ppdIdx = findHeaderIndex(headers, ["PPD"]);
  const namaSekolahIdx = findHeaderIndex(headers, ["NAMASEKOLAH", "NAMA SEKOLAH", "NAMA_SEKOLAH", "NAMA_INSTITUSI"]);
  const kodSekolahIdx = findHeaderIndex(headers, ["KODSEKOLAH", "KOD SEKOLAH", "KOD_SEKOLAH"]);
  const namaRuangIdx = findHeaderIndex(headers, ["NAMA_RUANG", "NAMA RUANG", "NAMARUANG"]);
  const aktifIdx = findHeaderIndex(headers, ["PENGGUNA AKTIF", "PENGGUNA_AKTIF", "AKTIF"]);
  const totalIdx = findHeaderIndex(headers, ["TOTAL PENGGUNA", "TOTAL_PENGGUNA", "JUMLAH PENGGUNA", "TOTAL"]);
  const peratusIdx = findHeaderIndex(headers, ["PERATUS"]);

  const records = [];
  const ruangSet = {};

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const negeri = negeriIdx !== -1 ? String(row[negeriIdx] || "").trim().toUpperCase() : "";
    const ppd = ppdIdx !== -1 ? String(row[ppdIdx] || "").trim().toUpperCase() : "";
    const namaSekolah = namaSekolahIdx !== -1 ? String(row[namaSekolahIdx] || "").trim() : "";
    const kodSekolah = kodSekolahIdx !== -1 ? String(row[kodSekolahIdx] || "").trim().toUpperCase() : "";
    const namaRuang = namaRuangIdx !== -1 ? String(row[namaRuangIdx] || "").trim() : "";
    const penggunaAktif = aktifIdx !== -1 ? Math.max(0, parseNumericValue(row[aktifIdx])) : 0;
    const totalPengguna = totalIdx !== -1 ? Math.max(0, parseNumericValue(row[totalIdx])) : 0;

    if (!kodSekolah && !namaSekolah && penggunaAktif === 0 && totalPengguna === 0) {
      continue;
    }

    let peratus = 0;
    if (totalPengguna > 0) {
      peratus = Math.round((penggunaAktif / totalPengguna) * 10000) / 10000;
    } else if (peratusIdx !== -1) {
      const rawCell = row[peratusIdx];
      const rawStr = String(rawCell || "");
      let parsedPct = Math.max(0, parseNumericValue(rawCell));
      if (rawStr.indexOf("%") !== -1 || parsedPct > 1) {
        parsedPct = parsedPct / 100;
      }
      peratus = Math.round(parsedPct * 10000) / 10000;
    }

    if (namaRuang) {
      ruangSet[namaRuang] = true;
    }

    records.push({
      negeri: negeri,
      ppd: ppd,
      nama_sekolah: namaSekolah,
      kodsekolah: kodSekolah,
      nama_ruang: namaRuang,
      pengguna_aktif: penggunaAktif,
      total_pengguna: totalPengguna,
      peratus: peratus
    });
  }

  return {
    found: true,
    sheetName: sheet.getName(),
    records: records,
    ruangList: Object.keys(ruangSet).sort()
  };
}

function readTeachersSheet(sheet, canWriteHeader) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    return [];
  }

  const headers = data[0].map(function (h) {
    return String(h || "").trim().toLowerCase();
  });
  const emailIndex = headers.indexOf("email");
  const nameIndex = headers.indexOf("name");
  const ppdIndex = headers.indexOf("ppd");
  const kodIndex = headers.indexOf("kodsekolah");
  const institusiIndex = headers.indexOf("nama_institusi");
  let statusIndex = headers.indexOf("status_pemakluman");

  if (statusIndex === -1) {
    statusIndex = 5;
    if (canWriteHeader) {
      sheet.getRange(1, statusIndex + 1).setValue("status_pemakluman");
    }
  }

  const records = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const emailVal = emailIndex !== -1 ? row[emailIndex] : "";
    const nameVal = nameIndex !== -1 ? row[nameIndex] : "";
    if (!emailVal && !nameVal) continue;
    records.push({
      id: i + 1,
      email: String(emailVal || "").trim(),
      name: String(nameVal || "").trim(),
      ppd: ppdIndex !== -1 ? String(row[ppdIndex] || "").trim() : "",
      kodsekolah: kodIndex !== -1 ? String(row[kodIndex] || "").trim() : "",
      nama_institusi: institusiIndex !== -1 ? String(row[institusiIndex] || "").trim() : "",
      status_pemakluman: String(row[statusIndex] || "").trim().toUpperCase() === "SELESAI"
    });
  }

  return records;
}

function doGet(e) {
  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const teacherSheet = ss.getSheets()[0];
    const records = teacherSheet ? readTeachersSheet(teacherSheet, hasLock) : [];
    const muridResult = readSummarySheet(ss, "Murid");
    const guruResult = readSummarySheet(ss, "Guru");

    return jsonResponse({
      status: "success",
      total_records: records.length,
      data: records,
      murid: muridResult.records,
      guru: guruResult.records,
      meta: {
        updated_at: new Date().toISOString(),
        murid_found: muridResult.found,
        guru_found: guruResult.found,
        murid_sheet_name: muridResult.sheetName,
        guru_sheet_name: guruResult.sheetName,
        total_murid_records: muridResult.records.length,
        total_guru_records: guruResult.records.length,
        nama_ruang_murid: muridResult.ruangList,
        nama_ruang_guru: guruResult.ruangList
      }
    });
  } catch (error) {
    return jsonResponse({
      status: "error",
      message: error.toString()
    });
  } finally {
    if (hasLock) {
      lock.releaseLock();
    }
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(10000);
  if (!hasLock) {
    return jsonResponse({
      status: "error",
      message: "Server is busy. Please try again."
    });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({
        status: "error",
        message: "Missing request body"
      });
    }

    const payload = JSON.parse(e.postData.contents);
    const targetEmail = String(payload.email || "").trim().toLowerCase();
    if (!targetEmail) {
      return jsonResponse({
        status: "error",
        message: "Missing email parameter"
      });
    }

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return jsonResponse({
        status: "error",
        message: "No teacher records found"
      });
    }

    const headers = data[0].map(function (h) {
      return String(h || "").trim().toLowerCase();
    });

    const emailIndex = headers.indexOf("email");
    if (emailIndex === -1) {
      return jsonResponse({
        status: "error",
        message: "Column email not found"
      });
    }

    let statusIndex = headers.indexOf("status_pemakluman");
    if (statusIndex === -1) {
      statusIndex = 5;
      sheet.getRange(1, statusIndex + 1).setValue("status_pemakluman");
    }

    const newStatus = payload.status === true ? "SELESAI" : "";

    let rowFound = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][emailIndex] || "").trim().toLowerCase() === targetEmail) {
        rowFound = i + 1;
        break;
      }
    }

    if (rowFound === -1) {
      return jsonResponse({
        status: "error",
        message: "Email record not found"
      });
    }

    sheet.getRange(rowFound, statusIndex + 1).setValue(newStatus);

    return jsonResponse({
      status: "success",
      email: payload.email,
      status_pemakluman: payload.status === true
    });
  } catch (error) {
    return jsonResponse({
      status: "error",
      message: error.toString()
    });
  } finally {
    lock.releaseLock();
  }
}