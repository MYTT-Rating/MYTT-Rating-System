/*************************************************
 * MYTT PLAYER REGISTRATION — WEBSITE WEB APP
 *
 * Spreadsheet:
 * 1Fb-GLAGGuRKQmZkGa7mhrrQhtNre9wGGCaFvDuA0oO4
 *
 * Existing admin flow preserved:
 * Registration -> manual Approved status -> Approve Players
 * -> private photo transfer -> Player Database -> Sync Website
 *************************************************/


/***********************
 * SETTINGS
 ***********************/

const JOIN_SPREADSHEET_ID =
  "1Fb-GLAGGuRKQmZkGa7mhrrQhtNre9wGGCaFvDuA0oO4";

const JOIN_STATUS_TTL_SECONDS = 600;

const JOIN_SHEETS = {
  REGISTRATION: "Player Registration",
  DATABASE: "Player Database"
};

const MYTT_ALLOWED_CLUBS = [
  "Independent Player",
  "Jomnittaku Jom365dayPingPong Center",
  "HTT Sports Center",
  "SEQ Seniors Table Tennis Challenge Series"
];

const REGISTRATION_PHOTO_FOLDER =
  "MYTT Registration Photos";


/***********************
 * ADMIN MENU
 ***********************/
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🏓 MYTT Admin")
    .addItem("Search Registered Player", "searchRegisteredPlayer")
    .addSeparator()
    .addItem("Approve Players", "approvePlayers")
    .addItem("Send Pending Decision Emails", "sendPendingDecisionEmails")
    .addItem("Migrate Pending Photos to Private Drive", "migratePendingPhotosToPrivateDrive")
    .addItem("Sync Website", "syncWebsite")
    .addItem("Normalize Consent Column", "normalizeConsentColumn")
    .addToUi();
}


/***********************
 * PLAYER DATABASE SEARCH
 ***********************/

/**
 * Search the official Player Database by MYTT ID or player name.
 * This is a read-only admin utility. It does not change registration records.
 */
function searchRegisteredPlayer() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    "MYTT Player Registration Checker",
    "Enter a Player Name or MYTT ID (for example, MYTT0025):",
    ui.ButtonSet.OK_CANCEL
  );

  if (response.getSelectedButton() !== ui.Button.OK) return;

  const query = cleanJoinText(response.getResponseText());
  if (!query) {
    ui.alert("Please enter a player name or MYTT ID.");
    return;
  }

  const ss = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(JOIN_SHEETS.DATABASE);
  if (!sheet) {
    ui.alert("Cannot find sheet: " + JOIN_SHEETS.DATABASE);
    return;
  }

  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) {
    ui.alert(
      "No registered players found.",
      "The Player Database does not contain any player records yet.",
      ui.ButtonSet.OK
    );
    return;
  }

  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  const col = getColumnMap(headers);
  ["MYTT ID", "Player Name", "Status"].forEach(function (name) {
    if (col[name] === undefined) {
      throw new Error("Missing Player Database column: " + name);
    }
  });

  const rows = sheet.getRange(2, 1, lastRow - 1, lastColumn).getDisplayValues();
  const needle = query.toLocaleLowerCase();
  const matches = [];

  rows.forEach(function (row, index) {
    const myttId = String(row[col["MYTT ID"]] || "").trim();
    const playerName = String(row[col["Player Name"]] || "").trim();
    const idMatch = myttId.toLocaleLowerCase().indexOf(needle) !== -1;
    const nameMatch = playerName.toLocaleLowerCase().indexOf(needle) !== -1;

    if (!idMatch && !nameMatch) return;

    matches.push({
      rowNumber: index + 2,
      myttId: myttId || "—",
      playerName: playerName || "Unnamed player",
      status: String(row[col["Status"]] || "").trim() || "Not specified",
      region: col["Region"] === undefined
        ? ""
        : String(row[col["Region"]] || "").trim(),
      club: col["Club"] === undefined
        ? "Independent Player"
        : String(row[col["Club"]] || "Independent Player").trim(),
      joined: col["Joined"] === undefined
        ? ""
        : String(row[col["Joined"]] || "").trim()
    });
  });

  if (matches.length === 0) {
    ui.alert(
      "PLAYER NOT FOUND",
      'No matching record was found in "Player Database" for: ' + query +
      "\n\nThis search checks the official Player Database only. Pending applications in Player Registration are not included.",
      ui.ButtonSet.OK
    );
    return;
  }

  const maxResults = 20;
  const shown = matches.slice(0, maxResults);
  const details = shown.map(function (player, index) {
    const lines = [
      (index + 1) + ". " + player.playerName,
      "   MYTT ID: " + player.myttId,
      "   Status: " + player.status
    ];
    if (player.region) lines.push("   Region: " + player.region);
    if (player.club) lines.push("   Club: " + player.club);
    if (player.joined) lines.push("   Joined: " + player.joined);
    return lines.join("\n");
  });

  let message =
    matches.length + " matching player record(s) found in Player Database.\n\n" +
    details.join("\n\n");

  if (matches.length > maxResults) {
    message += "\n\nShowing the first " + maxResults + " results only.";
  }

  ui.alert(
    "REGISTERED PLAYER FOUND",
    message,
    ui.ButtonSet.OK
  );
}


/***********************
 * WEBSITE REGISTRATION
 ***********************/

/**
 * Website POST fields:
 * submissionId
 * playerName
 * gripStyle
 * playingHand
 * blade
 * forehandRubber
 * backhandRubber
 * consent
 *
 * Optional profile photo:
 * photoData = base64 only (no data: prefix)
 * photoName
 * photoType
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  let submissionId = "";

  try {
    if (!e || !e.parameter) {
      submissionId = Utilities.getUuid();

      return respondJoin(submissionId, {
        status: "error",
        message: "Missing registration data."
      });
    }

    submissionId =
      cleanJoinText(e.parameter.submissionId) ||
      Utilities.getUuid();

    // Never use arbitrary client strings as a path, key or file name.
    if (!/^[a-zA-Z0-9_-]{1,96}$/.test(submissionId)) {
      return respondJoin("invalid_submission", {
        status: "error",
        message: "Invalid submission ID. Please refresh and try again."
      });
    }

    // Honeypot: the website form must include an off-screen field named "website".
    // Real users leave it empty; simple automated form fillers often populate it.
    if (cleanJoinText(e.parameter.website)) {
      console.warn("MYTT Join honeypot triggered.");
      return respondJoin(submissionId, {
        status: "error",
        message: "Registration could not be verified. Please try again."
      });
    }

    /*
     * Idempotency protection.
     * A browser/network retry with the same submission ID
     * will not create a second registration row.
     */
    try {
      const existing =
        CacheService
          .getScriptCache()
          .get(
            "MYTT_JOIN_SUBMISSION_" +
            submissionId
          );

      if (existing) {
        return createJoinResponse(
          JSON.parse(existing)
        );
      }
    } catch (duplicateCheckError) {
      console.warn(
        "Could not check previous Join MYTT submission: " +
        duplicateCheckError.message
      );
    }

    const ss =
      SpreadsheetApp.openById(
        JOIN_SPREADSHEET_ID
      );

    const regSheet =
      ss.getSheetByName(
        JOIN_SHEETS.REGISTRATION
      );

    if (!regSheet) {
      throw new Error(
        "Cannot find sheet: " +
        JOIN_SHEETS.REGISTRATION
      );
    }

    ensurePhotoPreviewColumn(
      regSheet
    );

    ensureSubmissionIdColumn(regSheet);
    ensureOptionalClubColumn_(regSheet);

    // Cache is only an optimization. The Sheet is the durable duplicate guard.
    // LockService serializes concurrent registration requests.
    if (registrationSubmissionExists(regSheet, submissionId)) {
      return respondJoin(submissionId, {
        status: "accepted",
        message: "Registration already received. Your MYTT player profile will be published after approval."
      });
    }

    const playerName =
      cleanJoinText(
        e.parameter.playerName
      );

// MYTT Player Email
const email =
  cleanJoinText(
    e.parameter.email
  ).toLowerCase();

    const region = cleanJoinText(e.parameter.region);
    const club = cleanJoinText(e.parameter.club) || "Independent Player";
    const gripStyle =
      cleanJoinText(
        e.parameter.gripStyle
      );

    const playingHand =
      cleanJoinText(
        e.parameter.playingHand
      );

    const blade =
      cleanJoinText(
        e.parameter.blade
      );

    const forehandRubber =
      cleanJoinText(
        e.parameter.forehandRubber
      );

    const backhandRubber =
      cleanJoinText(
        e.parameter.backhandRubber
      );

    const consent =
      cleanJoinText(
        e.parameter.consent
      );

    if (!playerName) {
      return respondJoin(submissionId, {
        status: "error",
        message:
          "Player Name is required."
      });
    }
// Validate MYTT Player Email
if (!email) {
  return respondJoin(submissionId, {
    status: "error",
    message: "Email Address is required."
  });
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)) {
  return respondJoin(submissionId, {
    status: "error",
    message: "Please enter a valid Email Address."
  });
}
    // Strict allowlists: never trust dropdown values supplied by the browser.
    // Keep this aligned with the existing website Region dropdown.
    if (region && !["Klang Valley", "Johor", "Kedah", "Kelantan", "Melaka", "Negeri Sembilan", "Pahang", "Penang", "Perak", "Terengganu", "Australia", "Ipoh"].includes(region)) {
      return respondJoin(submissionId, {status: "error", message: "Please select a valid region."});
    }
    if (!MYTT_ALLOWED_CLUBS.includes(club)) {
      return respondJoin(submissionId, {status: "error", message: "Please select a valid MYTT club or Independent Player."});
    }
    if (["Shakehand", "Penhold"].indexOf(gripStyle) === -1) {
      return respondJoin(submissionId, {
        status: "error",
        message: "Please select a valid Grip Style."
      });
    }

    if (["Right-handed", "Left-handed"].indexOf(playingHand) === -1) {
      return respondJoin(submissionId, {
        status: "error",
        message: "Please select a valid Playing Hand."
      });
    }

    if (!blade || blade.length > 120) {
      return respondJoin(submissionId, {
        status: "error",
        message: "A valid Blade entry is required."
      });
    }

    if (!forehandRubber || forehandRubber.length > 120) {
      return respondJoin(submissionId, {
        status: "error",
        message: "A valid Forehand Rubber entry is required."
      });
    }

    if (!backhandRubber || backhandRubber.length > 120) {
      return respondJoin(submissionId, {
        status: "error",
        message: "A valid Backhand Rubber entry is required."
      });
    }

    // The registration flow requires a profile photo. Validate before writing a row.
    const photoData = cleanJoinText(e.parameter.photoData);
    const photoType = cleanJoinText(e.parameter.photoType) || "image/jpeg";
    if (!photoData) {
      return respondJoin(submissionId, {
        status: "error",
        message: "A profile photo is required."
      });
    }
    // Validate JPEG payload before creating the registration row.
    try {
      validateJoinPhotoBytes(photoData, photoType);
    } catch (photoValidationError) {
      return respondJoin(submissionId, {
        status: "error",
        message: "Please upload a valid JPG profile photo."
      });
    }

    // Basic per-email throttling. This is an abuse barrier, not a substitute for CAPTCHA.
    const emailRateKey = "MYTT_JOIN_RATE_" +
      Utilities.base64EncodeWebSafe(
        Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email)
      ).slice(0, 32);
    const cache = CacheService.getScriptCache();
    const rateCount = Number(cache.get(emailRateKey) || 0);
    if (rateCount >= 3) {
      return respondJoin(submissionId, {
        status: "error",
        message: "Too many registration attempts. Please try again later."
      });
    }
    cache.put(emailRateKey, String(rateCount + 1), 600);

    if (
      consent.toLowerCase() !==
      "yes"
    ) {
      return respondJoin(submissionId, {
        status: "error",
        message:
          "You must agree to the MYTT publication consent before registering."
      });
    }

    /*
     * SAFETY-FIRST ORDER:
     * 1) Save the registration row FIRST.
     * 2) Then process the optional photo.
     *
     * A photo problem can therefore never make the whole
     * registration disappear.
     */
    const submittedRow =
      appendWebsiteRegistration(
        regSheet,
        {
          timestamp: new Date(),
          playerName: playerName,
          email: email,
          region: region,
          club: club,
          gripStyle: gripStyle,
          playingHand: playingHand,
          blade: blade,
          forehandRubber:
            forehandRubber,
          backhandRubber:
            backhandRubber,
          profilePhoto: "",
          consent:
            "YES",
          status: "Pending",
          processed: "",
          submissionId:
            submissionId
        }
      );

    let photoWarning = "";

    if (photoData) {
      try {
        const pendingPhotoPath =
          savePendingPhotoToPrivateDrive(
            photoData,
            photoType,
            submissionId
          );

        setRegistrationPhotoValue(
          regSheet,
          submittedRow,
          pendingPhotoPath
        );

        setRegistrationPhotoPreview(
          regSheet,
          submittedRow,
          pendingPhotoPath
        );

      } catch (photoError) {
        console.error(
          "Registration saved, but profile photo upload failed: " +
          photoError.message
        );

        photoWarning =
          " Registration was saved, but the profile photo could not be uploaded.";
      }
    }

    return respondJoin(submissionId, {
      status: "accepted",
      message:
        "Registration received. Your MYTT player profile will be published after approval." +
        photoWarning
    });

  } catch (error) {
    console.error(error);

    return respondJoin(submissionId, {
      status: "error",
      message:
        error && error.message
          ? error.message
          : "Unexpected Join MYTT registration error."
    });

  } finally {
    lock.releaseLock();
  }
}


/**
 * JSONP status polling:
 * /exec?action=status&id=abc&callback=myCallback
 */
function doGet(e) {
  const params =
    e && e.parameter
      ? e.parameter
      : {};

  if (
    cleanJoinText(params.action) !==
    "status"
  ) {
    return ContentService
      .createTextOutput(
        "MYTT Player Registration API"
      )
      .setMimeType(
        ContentService.MimeType.TEXT
      );
  }

  const submissionId =
    cleanJoinText(params.id);

  const callback =
    cleanJoinText(params.callback)
      .replace(
        /[^A-Za-z0-9_$\.]/g,
        ""
      );

  let payload = {
    source:
      "MYTT_JOIN_WEB_APP",
    submissionId:
      submissionId,
    status:
      "pending",
    message:
      "MYTT is still processing this registration."
  };

  if (submissionId) {
    try {
      const cached =
        CacheService
          .getScriptCache()
          .get(
            "MYTT_JOIN_SUBMISSION_" +
            submissionId
          );

      if (cached) {
        payload =
          JSON.parse(cached);
      }

    } catch (error) {
      payload = {
        source:
          "MYTT_JOIN_WEB_APP",
        submissionId:
          submissionId,
        status:
          "error",
        message:
          "Could not read registration status: " +
          error.message
      };
    }
  }

  const safeJson =
    JSON.stringify(payload)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");

  const functionName =
    callback ||
    "MYTTJoinStatusCallback";

  return ContentService
    .createTextOutput(
      functionName +
      "(" +
      safeJson +
      ");"
    )
    .setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
}


function respondJoin(
  submissionId,
  result
) {
  const payload =
    Object.assign(
      {
        source:
          "MYTT_JOIN_WEB_APP",
        submissionId:
          submissionId
      },
      result || {}
    );

  try {
    CacheService
      .getScriptCache()
      .put(
        "MYTT_JOIN_SUBMISSION_" +
        submissionId,
        JSON.stringify(payload),
        JOIN_STATUS_TTL_SECONDS
      );
  } catch (error) {
    console.warn(
      "Could not cache Join MYTT status: " +
      error.message
    );
  }

  return createJoinResponse(
    payload
  );
}


function createJoinResponse(
  payload
) {
  const safeJson =
    JSON.stringify(payload)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");

  const html =
    "<!doctype html>" +
    "<html><head>" +
    "<meta charset='utf-8'>" +
    "</head><body>" +
    "<script>" +
    "(function(){" +
    "var payload=" +
    safeJson +
    ";" +
    "try{" +
    "window.top.postMessage(payload,'*');" +
    "}catch(e){}" +
    "try{" +
    "window.parent.postMessage(payload,'*');" +
    "}catch(e){}" +
    "})();" +
    "<\\/script>" +
    "</body></html>";

  return HtmlService
    .createHtmlOutput(html)
    .setXFrameOptionsMode(
      HtmlService.XFrameOptionsMode.ALLOWALL
    );
}


/***********************
 * REGISTRATION WRITE
 ***********************/

function appendWebsiteRegistration(
  sheet,
  data
) {
  const lastColumn =
    sheet.getLastColumn();

  if (lastColumn < 1) {
    throw new Error(
      "Player Registration has no header row."
    );
  }

  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        lastColumn
      )
      .getDisplayValues()[0];

  const col =
    getColumnMap(headers);

  if (data.region && col["Region"] === undefined) throw new Error("Add a Region header to Player Registration.");
  const row =
    new Array(
      headers.length
    ).fill("");

  setRegistrationValue(
    row,
    col,
    ["Timestamp"],
    data.timestamp
  );

  setRegistrationValue(
    row,
    col,
    ["Player Name"],
    data.playerName
  );
setRegistrationValue(
  row,
  col,
  ["Email"],
  data.email
);
  if (data.region) row[col["Region"]] = data.region;
  setRegistrationValue(
    row,
    col,
    ["Club"],
    data.club || "Independent Player",
    false
  );
  setRegistrationValue(
    row,
    col,
    ["Grip Style"],
    data.gripStyle
  );

  setRegistrationValue(
    row,
    col,
    ["Playing Hand"],
    data.playingHand
  );

  setRegistrationValue(
    row,
    col,
    ["Blade"],
    data.blade
  );

  setRegistrationValue(
    row,
    col,
    ["Forehand Rubber"],
    data.forehandRubber
  );

  setRegistrationValue(
    row,
    col,
    ["Backhand Rubber"],
    data.backhandRubber
  );

  setRegistrationValue(
    row,
    col,
    ["Profile Photo"],
    data.profilePhoto
  );

  setRegistrationValue(
    row,
    col,
    ["Photo Preview"],
    "",
    false
  );

  setRegistrationValue(
    row,
    col,
    ["Status"],
    data.status
  );

  setRegistrationValue(
    row,
    col,
    ["Processed"],
    data.processed
  );

  setRegistrationValue(
    row,
    col,
    [
      "Submission ID",
      "SubmissionId"
    ],
    data.submissionId,
    false
  );

  /*
   * Consent question header can be long, so find it
   * by either a normal "Consent" heading or keywords.
   */
  let consentIndex = -1;

  if (
    Object.prototype.hasOwnProperty.call(
      col,
      "Consent"
    )
  ) {
    consentIndex =
      col["Consent"];
  } else if (
    Object.prototype.hasOwnProperty.call(
      col,
      "Agreement"
    )
  ) {
    consentIndex =
      col["Agreement"];
  }

  if (consentIndex === -1) {
    const normalizedHeaders =
      headers.map(function(h) {
        return cleanJoinText(h)
          .toLowerCase();
      });

    consentIndex =
      normalizedHeaders.findIndex(
        function(h) {
          return (
            h.includes("consent") ||
            (
              h.includes("agree") &&
              h.includes("mytt")
            )
          );
        }
      );
  }

  if (consentIndex >= 0) {
    row[consentIndex] =
      data.consent;
  }

  // Google Sheets treats leading '=' as a formula even when submitted as text.
  // Prefix dangerous untrusted values with an apostrophe before appending.
  ["Player Name", "Grip Style", "Playing Hand", "Blade", "Forehand Rubber", "Backhand Rubber"].forEach(function (key) {
    if (Object.prototype.hasOwnProperty.call(col, key)) {
      const index = col[key];
      if (typeof row[index] === "string" && /^[=+@\-]/.test(row[index])) {
        row[index] = "'" + row[index];
      }
    }
  });

  sheet.appendRow(row);
  return sheet.getLastRow();
}


function setRegistrationValue(
  row,
  col,
  headerNames,
  value,
  required
) {
  if (
    required === undefined
  ) {
    required = true;
  }

  for (
    let i = 0;
    i < headerNames.length;
    i++
  ) {
    const name =
      headerNames[i];

    if (
      Object.prototype
        .hasOwnProperty
        .call(col, name)
    ) {
      row[col[name]] =
        value;
      return;
    }
  }

  if (required) {
    throw new Error(
      "Cannot find column in Player Registration: " +
      headerNames[0]
    );
  }
}


/***********************
 * PENDING PHOTO — PRIVATE GOOGLE DRIVE
 *
 * Public avatars continue to use the existing GitHub `avatars/` folder.
 * A pending photo must NEVER be committed to public `pending-avatars/`.
 * The folder is created in the Apps Script deployment owner's My Drive.
 ***********************/

function getPrivateRegistrationPhotoFolder() {
  const props = PropertiesService.getScriptProperties();
  const propKey = "MYTT_PRIVATE_PENDING_FOLDER_ID";
  let folderId = props.getProperty(propKey);
  let folder;

  if (folderId) {
    folder = DriveApp.getFolderById(folderId);
  } else {
    folder = DriveApp.createFolder(REGISTRATION_PHOTO_FOLDER + " - PRIVATE");
    props.setProperty(propKey, folder.getId());
  }

  // Refuse to store applicant photos in a link-public folder.
  if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error("Pending photo folder is not private. Check Drive sharing settings.");
  }
  return folder;
}

function validateJoinPhotoBytes(base64Data, mimeType) {
  const mime = String(mimeType || "image/jpeg").toLowerCase();
  if (mime !== "image/jpeg") {
    throw new Error("Only JPEG profile photos are accepted by the registration backend.");
  }
  if (!base64Data || base64Data.length > 8 * 1024 * 1024 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Data)) {
    throw new Error("Invalid or oversized profile photo data.");
  }
  const bytes = Utilities.base64Decode(base64Data);
  if (bytes.length < 16 || bytes.length > 4 * 1024 * 1024 ||
      (bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216 ||
      (bytes[2] & 255) !== 255) {
    throw new Error("Profile photo must be a valid JPEG smaller than 4 MB.");
  }
  return bytes;
}

function savePendingPhotoToPrivateDrive(base64Data, mimeType, submissionId) {
  const bytes = validateJoinPhotoBytes(base64Data, mimeType);
  const file = getPrivateRegistrationPhotoFolder().createFile(
    Utilities.newBlob(bytes, "image/jpeg", submissionId + ".jpg")
  );
  if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    file.setTrashed(true);
    throw new Error("The new registration photo is not private.");
  }
  return "https://drive.google.com/file/d/" + file.getId() + "/view";
}

function ensureSubmissionIdColumn(sheet) {
  const last = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, last).getDisplayValues()[0];
  const columns = getColumnMap(headers);
  if (!Object.prototype.hasOwnProperty.call(columns, "Submission ID") &&
      !Object.prototype.hasOwnProperty.call(columns, "SubmissionId")) {
    sheet.getRange(1, last + 1).setValue("Submission ID");
  }
}

function registrationSubmissionExists(sheet, submissionId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const columns = getColumnMap(headers);
  const index = Object.prototype.hasOwnProperty.call(columns, "Submission ID")
    ? columns["Submission ID"] : columns["SubmissionId"];
  if (index === undefined) return false;
  return sheet.getRange(2, index + 1, lastRow - 1, 1).getDisplayValues()
    .some(function (row) { return String(row[0]).trim() === submissionId; });
}

function setRegistrationPhotoValue(
  sheet,
  rowNumber,
  photoValue
) {
  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        sheet.getLastColumn()
      )
      .getDisplayValues()[0];

  const col =
    getColumnMap(headers);

  if (
    !Object.prototype
      .hasOwnProperty
      .call(
        col,
        "Profile Photo"
      )
  ) {
    throw new Error(
      "Cannot find column in Player Registration: Profile Photo"
    );
  }

  sheet
    .getRange(
      rowNumber,
      col["Profile Photo"] + 1
    )
    .setValue(photoValue);
}


function ensurePhotoPreviewColumn(
  sheet
) {
  const lastColumn =
    Math.max(
      sheet.getLastColumn(),
      1
    );

  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        lastColumn
      )
      .getDisplayValues()[0]
      .map(function(value) {
        return String(value || "").trim();
      });

  let previewIndex =
    headers.indexOf(
      "Photo Preview"
    );

  if (previewIndex === -1) {
    previewIndex =
      lastColumn;

    sheet
      .getRange(
        1,
        previewIndex + 1
      )
      .setValue(
        "Photo Preview"
      );
  }

  sheet.setColumnWidth(
    previewIndex + 1,
    125
  );

  return previewIndex;
}


function setRegistrationPhotoPreview(sheet, rowNumber, photoReference) {
  const previewIndex = ensurePhotoPreviewColumn(sheet);
  const cell = sheet.getRange(rowNumber, previewIndex + 1);
  const driveFileId = extractDriveFileId(photoReference);
  if (driveFileId) {
    const url = "https://drive.google.com/file/d/" + driveFileId + "/view";
    cell.setFormula('=HYPERLINK("' + url + '","🔒 View private photo")');
  } else {
    // Never expose a public raw GitHub URL in a new registration preview.
    cell.setValue("Migration required: pending GitHub photo");
  }
  sheet.setRowHeight(rowNumber, 45);
}

function markRegistrationPhotoApproved(
  sheet,
  rowNumber
) {
  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        sheet.getLastColumn()
      )
      .getDisplayValues()[0];

  const col =
    getColumnMap(headers);

  if (
    Object.prototype
      .hasOwnProperty
      .call(
        col,
        "Photo Preview"
      )
  ) {
    sheet
      .getRange(
        rowNumber,
        col["Photo Preview"] + 1
      )
      .setValue(
        "Approved ✓"
      );

    /*
     * Pending rows stay tall for photo review.
     * Once approved, shrink the row back to a compact normal height.
     */
    sheet.setRowHeight(
      rowNumber,
      28
    );
  }
}


/**
 * Supports:
 * - New website registrations stored in pending-avatars/
 * - Older Drive URLs from the previous Google Form flow
 */
function uploadPhotoToGitHub(photoReference, myttId) {
  if (!photoReference) return "";
  const value = String(photoReference).trim();
  let blob;
  if (value.indexOf("pending-avatars/") === 0) {
    // Legacy references are supported until an admin migrates them.
    blob = getGitHubBlob(value);
  } else {
    const fileId = extractDriveFileId(value);
    if (!fileId) throw new Error("Unsupported private profile photo reference.");
    blob = DriveApp.getFileById(fileId).getBlob();
  }
  const publicPath = "avatars/" + myttId + ".jpg";
  uploadBlobToGitHub(publicPath, blob, "Upload approved avatar " + myttId);
  // Do NOT destroy the private original here. Approval may still fail.
  return publicPath;
}

function cleanupPendingPhotoAfterApproval(photoReference, myttId) {
  if (!photoReference) return;
  const value = String(photoReference).trim();
  try {
    if (value.indexOf("pending-avatars/") === 0) {
      deleteGitHubFile(value, "Remove approved pending avatar " + myttId);
    } else {
      const fileId = extractDriveFileId(value);
      if (fileId) DriveApp.getFileById(fileId).setTrashed(true);
    }
  } catch (error) {
    // The approved copy has already been uploaded. Cleanup can be retried manually.
    console.warn("Private/legacy photo cleanup failed for " + myttId + ": " + error.message);
  }
}

/**
 * One-time migration for pending photos stored in the public repository.
 * Run BEFORE deleting the old public directory and verify all rows first.
 * Will not overwrite missing or unsupported references.
 */
function migratePendingPhotosToPrivateDrive() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID)
      .getSheetByName(JOIN_SHEETS.REGISTRATION);
    if (!sheet) throw new Error("Missing registration sheet.");
    ensurePhotoPreviewColumn(sheet);
    const data = sheet.getDataRange().getValues();
    const col = getColumnMap(data[0]);
    if (col["Profile Photo"] === undefined) throw new Error("Missing Profile Photo column.");
    let moved = 0;
    const failures = [];
    for (let i = 1; i < data.length; i++) {
      const ref = String(data[i][col["Profile Photo"]] || "").trim();
      if (ref.indexOf("pending-avatars/") !== 0) continue;
      try {
        const blob = getGitHubBlob(ref);
        const newFile = getPrivateRegistrationPhotoFolder().createFile(blob);
        if (newFile.getSharingAccess() !== DriveApp.Access.PRIVATE) {
          newFile.setTrashed(true);
          throw new Error("Migrated photo is not private");
        }
        const newRef = "https://drive.google.com/file/d/" + newFile.getId() + "/view";
        setRegistrationPhotoValue(sheet, i + 1, newRef);
        setRegistrationPhotoPreview(sheet, i + 1, newRef);
        // Delete the old public copy after the private reference has been saved.
        deleteGitHubFile(ref, "Move pending registration photo to private storage");
        moved++;
      } catch (error) {
        failures.push("Row " + (i + 1) + ": " + error.message);
        console.error("Pending photo migration failed row " + (i + 1) + ": " + error.message);
      }
    }
    SpreadsheetApp.getUi().alert(
      "Moved pending photos: " + moved +
      ". Errors: " + failures.length +
      (failures.length ? "\n" + failures.slice(0, 8).join("\n") : "") +
      "\nCheck GitHub for old files and history; migration does not erase commits."
    );
  } finally {
    lock.releaseLock();
  }
}

function getGitHubBlob(
  filePath
) {
  const props =
    PropertiesService
      .getScriptProperties();

  const token =
    props.getProperty(
      "GITHUB_TOKEN"
    );

  const owner =
    props.getProperty(
      "GITHUB_OWNER"
    );

  const repo =
    props.getProperty(
      "GITHUB_REPO"
    );

  const branch =
    props.getProperty(
      "GITHUB_BRANCH"
    ) || "main";

  if (
    !token ||
    !owner ||
    !repo
  ) {
    throw new Error(
      "Missing GitHub script properties."
    );
  }

  const apiUrl =
    "https://api.github.com/repos/" +
    owner +
    "/" +
    repo +
    "/contents/" +
    filePath +
    "?ref=" +
    encodeURIComponent(branch);

  const response =
    UrlFetchApp.fetch(
      apiUrl,
      {
        method: "get",
        headers: {
          Authorization:
            "token " + token,
          Accept:
            "application/vnd.github.v3+json"
        },
        muteHttpExceptions:
          true
      }
    );

  if (
    response.getResponseCode() !==
    200
  ) {
    throw new Error(
      "Cannot read pending GitHub avatar: " +
      response.getContentText()
    );
  }

  const data =
    JSON.parse(
      response.getContentText()
    );

  const bytes =
    Utilities.base64Decode(
      String(data.content || "")
        .replace(/\s/g, "")
    );

  return Utilities.newBlob(
    bytes,
    "image/jpeg",
    filePath.split("/").pop()
  );
}


function deleteGitHubFile(
  filePath,
  commitMessage
) {
  const props =
    PropertiesService
      .getScriptProperties();

  const token =
    props.getProperty(
      "GITHUB_TOKEN"
    );

  const owner =
    props.getProperty(
      "GITHUB_OWNER"
    );

  const repo =
    props.getProperty(
      "GITHUB_REPO"
    );

  const branch =
    props.getProperty(
      "GITHUB_BRANCH"
    ) || "main";

  const apiUrl =
    "https://api.github.com/repos/" +
    owner +
    "/" +
    repo +
    "/contents/" +
    filePath;

  const getResponse =
    UrlFetchApp.fetch(
      apiUrl +
      "?ref=" +
      encodeURIComponent(branch),
      {
        method: "get",
        headers: {
          Authorization:
            "token " + token,
          Accept:
            "application/vnd.github.v3+json"
        },
        muteHttpExceptions:
          true
      }
    );

  if (
    getResponse.getResponseCode() !==
    200
  ) {
    return;
  }

  const data =
    JSON.parse(
      getResponse.getContentText()
    );

  const deleteResponse =
    UrlFetchApp.fetch(
      apiUrl,
      {
        method: "delete",
        headers: {
          Authorization:
            "token " + token,
          Accept:
            "application/vnd.github.v3+json"
        },
        contentType:
          "application/json",
        payload:
          JSON.stringify({
            message:
              commitMessage,
            sha:
              data.sha,
            branch:
              branch
          }),
        muteHttpExceptions:
          true
      }
    );

  const responseCode =
    deleteResponse.getResponseCode();

  if (
    responseCode !== 200 &&
    responseCode !== 204
  ) {
    throw new Error(
      "GitHub pending avatar delete failed: " +
      deleteResponse.getContentText()
    );
  }
}


function extractDriveFileId(url) {
  const text =
    String(url || "");

  let match =
    text.match(
      /[?&]id=([^&]+)/
    );

  if (match) {
    return match[1];
  }

  match =
    text.match(
      /\/file\/d\/([^/]+)/
    );

  if (match) {
    return match[1];
  }

  return null;
}


/***********************
 * CONSENT COLUMN CLEANUP
 ***********************/

/**
 * One-time admin helper:
 * - Renames Agreement -> Consent
 * - Converts clear affirmative entries to YES; leaves unknown entries for review
 *
 * Run from:
 * 🏓 MYTT Admin -> Normalize Consent Column
 */
function normalizeConsentColumn() {
  const ss =
    SpreadsheetApp.getActiveSpreadsheet();

  const sheet =
    ss.getSheetByName(
      "Player Registration"
    );

  if (!sheet) {
    throw new Error(
      "Cannot find sheet: Player Registration"
    );
  }

  const lastColumn =
    sheet.getLastColumn();

  const lastRow =
    sheet.getLastRow();

  if (lastColumn < 1) {
    throw new Error(
      "Player Registration has no columns."
    );
  }

  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        lastColumn
      )
      .getDisplayValues()[0]
      .map(function(value) {
        return String(value || "").trim();
      });

  let consentIndex =
    headers.indexOf(
      "Consent"
    );

  if (consentIndex === -1) {
    consentIndex =
      headers.indexOf(
        "Agreement"
      );
  }

  if (consentIndex === -1) {
    consentIndex =
      headers.findIndex(
        function(header) {
          const h =
            header.toLowerCase();

          return (
            h.includes("consent") ||
            (
              h.includes("agree") &&
              h.includes("mytt")
            )
          );
        }
      );
  }

  if (consentIndex === -1) {
    throw new Error(
      "Cannot find Agreement / Consent column."
    );
  }

  sheet
    .getRange(
      1,
      consentIndex + 1
    )
    .setValue(
      "Consent"
    );

  if (lastRow >= 2) {
    const range =
      sheet.getRange(
        2,
        consentIndex + 1,
        lastRow - 1,
        1
      );

    const values =
      range.getValues();

    const normalized =
      values.map(
        function(row) {
          const value =
            String(
              row[0] || ""
            ).trim();

          // Do not convert "NO" or a refusal into publication consent.
          // Unknown legacy text is left unchanged for manual review.
          if (/^(yes|y|true|agree|agreed|i agree|1)$/i.test(value)) return ["YES"];
          if (/^(no|n|false|disagree|0)$/i.test(value)) return [""];
          return [value];
        }
      );

    range.setValues(
      normalized
    );
  }

  SpreadsheetApp
    .getUi()
    .alert(
      "Consent column normalized successfully."
    );
}


/***********************
 * EXISTING ADMIN FLOW
 ***********************/

function approvePlayers() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID);
    const regSheet = ss.getSheetByName(JOIN_SHEETS.REGISTRATION);
    const dbSheet = ss.getSheetByName(JOIN_SHEETS.DATABASE);
    if (!regSheet || !dbSheet) throw new Error("Missing registration or player database sheet.");

    ensurePhotoPreviewColumn(regSheet);
    ensureOptionalClubColumn_(regSheet);
    ensureOptionalClubColumn_(dbSheet);
    const regData = regSheet.getDataRange().getValues();
    const dbData = dbSheet.getDataRange().getValues();
    const reg = getColumnMap(regData[0]);
    const db = getColumnMap(dbData[0]);
    ["Status", "Processed", "MYTT ID", "Profile Photo",
 "Player Name", "Email", "Email Notified",
 "Grip Style", "Playing Hand", "Blade",
 "Forehand Rubber", "Backhand Rubber", "Timestamp", "Club"]
      .forEach(function (name) {
        if (reg[name] === undefined) throw new Error("Missing registration column: " + name);
      });
    ["MYTT ID", "Player Name", "Grip", "Hand", "Blade", "FH", "BH", "Photo", "Status", "Joined", "Club"]
      .forEach(function (name) {
        if (db[name] === undefined) throw new Error("Missing player database column: " + name);
      });

    let next = Math.max(
      getNextMyttIdNumber(dbData, db["MYTT ID"]),
      getNextMyttIdNumber(regData, reg["MYTT ID"])
    );
    const dbRowsById = new Map();
    for (let j = 1; j < dbData.length; j++) {
      const existingId = String(dbData[j][db["MYTT ID"]] || "").trim();
      if (existingId) dbRowsById.set(existingId, j + 1);
    }
    let approved = 0;
    const failures = [];

    for (let i = 1; i < regData.length; i++) {
      const row = regData[i];
      const status = String(row[reg["Status"]] || "").trim();
      const processed = String(row[reg["Processed"]] || "").trim().toUpperCase();
      if (status !== "Approved" || processed === "YES") continue;

      const rowNumber = i + 1;
      try {
        let myttId = String(row[reg["MYTT ID"]] || "").trim();
        if (myttId && !/^MYTT\d{4,}$/.test(myttId)) {
          throw new Error("Existing MYTT ID is not valid: " + myttId);
        }
        if (!myttId) {
          myttId = "MYTT" + String(next++).padStart(4, "0");
          // Persist the planned ID so a failed upload can be retried safely.
          regSheet.getRange(rowNumber, reg["MYTT ID"] + 1).setValue(myttId);
        }

        const photo = String(row[reg["Profile Photo"]] || "").trim();
        // Upload first, insert database record only after successful upload.
        const publicPhoto = uploadPhotoToGitHub(photo, myttId);
        const existingDbRowNumber = dbRowsById.get(myttId);
        if (existingDbRowNumber) {
          const oldName = String(dbData[existingDbRowNumber - 1][db["Player Name"]] || "").trim();
          const newName = String(row[reg["Player Name"]] || "").trim();
          if (oldName !== newName) {
            throw new Error("MYTT ID already belongs to another player: " + myttId);
          }
        }
        if (!existingDbRowNumber) {
          const newDbRow = new Array(dbData[0].length).fill("");
          newDbRow[db["MYTT ID"]] = myttId;
          newDbRow[db["Player Name"]] = row[reg["Player Name"]];
          newDbRow[db["Grip"]] = row[reg["Grip Style"]];
          newDbRow[db["Hand"]] = row[reg["Playing Hand"]];
          newDbRow[db["Blade"]] = row[reg["Blade"]];
          newDbRow[db["FH"]] = row[reg["Forehand Rubber"]];
          newDbRow[db["BH"]] = row[reg["Backhand Rubber"]];
          newDbRow[db["Photo"]] = publicPhoto;
          newDbRow[db["Status"]] = "Approved";
          newDbRow[db["Club"]] = row[reg["Club"]] || "Independent Player";
          if (reg.Region !== undefined && row[reg.Region]) {
            if (db.Region !== 10) throw new Error("Player Database column K must be Region.");
            newDbRow[db.Region] = row[reg.Region];
          }
          newDbRow[db["Joined"]] = row[reg["Timestamp"]];
          dbSheet.appendRow(newDbRow);
          dbRowsById.set(myttId, dbSheet.getLastRow());
        } else {
          // Resume an interrupted approval without duplicating the player row.
          dbSheet.getRange(existingDbRowNumber, db["Photo"] + 1).setValue(publicPhoto);
          dbSheet.getRange(existingDbRowNumber, db["Club"] + 1).setValue(row[reg["Club"]] || "Independent Player");
        }
        markRegistrationPhotoApproved(regSheet, rowNumber);
        regSheet.getRange(rowNumber, reg["Processed"] + 1).setValue("YES");
       cleanupPendingPhotoAfterApproval(photo, myttId);

// Send approval email only after successful player processing.
try {

  sendMyttDecisionEmailForRow_(
    regSheet,
    rowNumber,
    "Approved"
  );

} catch (emailError) {

  console.error(
    "Player approved, but email failed for row " +
    rowNumber + ": " + emailError.message
  );

}

approved++;
      } catch (error) {
        failures.push("Row " + rowNumber + ": " + error.message);
        console.error("Approval failed row " + rowNumber + ": " + error.message);
        // Leave Processed blank so the same MYTT ID can be retried.
      }
    }

    SpreadsheetApp.getUi().alert(
      "Successfully processed players: " + approved + ". Failures: " + failures.length +
      (failures.length ? "\n" + failures.slice(0, 8).join("\n") : "")
    );
  } finally {
    lock.releaseLock();
  }
}

function sendMyttDecisionEmail(email, playerName, status, myttId, rejectionReason) {

  const approved = status === "Approved";

  const reason = String(rejectionReason || "").trim();

  if (!approved && !reason) {
    throw new Error("Rejection reason is required.");
  }

  const subject = approved
    ? "MYTT Registration Approved"
    : "MYTT Registration Update";

  const body = approved
    ? `Hi ${playerName},

Congratulations! Your MYTT player registration has been approved.

Your MYTT Player ID: ${myttId}

Welcome to the MYTT community!

Visit https://mytt.my to explore your player profile and rankings.

Regards,
MYTT Admin
Malaysia Table Tennis Rating System`

    : `Hi ${playerName},

Thank you for applying to join MYTT.

After reviewing your registration, we regret to inform you that your application has not been approved.

Reason for rejection:

${reason}

If you need further clarification, please contact MYTT Admin.

Regards,
MYTT Admin
Malaysia Table Tennis Rating System`;

  MailApp.sendEmail({
    to: email,
    subject: subject,
    body: body,
    name: "MYTT Admin"
  });
}


function sendMyttDecisionEmailForRow_(sheet, rowNumber, expectedStatus) {

  const lastColumn = sheet.getLastColumn();

  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0];

  const col = getColumnMap(headers);

  ["Status", "Player Name", "Email", "Email Notified"].forEach(function(name) {
    if (col[name] === undefined) {
      throw new Error("Missing column: " + name);
    }
  });

  if (expectedStatus === "Approved") {
    ["Processed", "MYTT ID"].forEach(function(name) {
      if (col[name] === undefined) {
        throw new Error("Missing column: " + name);
      }
    });
  }

  if (expectedStatus === "Rejected") {
    if (col["Rejection Reason"] === undefined) {
      throw new Error("Missing column: Rejection Reason");
    }
  }

  const row = sheet
    .getRange(rowNumber, 1, 1, lastColumn)
    .getValues()[0];

  const status = String(row[col["Status"]] || "").trim();

  const marker = String(row[col["Email Notified"]] || "").trim();

  if (status !== expectedStatus) return false;

  const rejectionReason = expectedStatus === "Rejected"
    ? String(row[col["Rejection Reason"]] || "").trim()
    : "";

  // Do not send rejection email without a reason.
  if (expectedStatus === "Rejected" && !rejectionReason) {
    return false;
  }

  // Prevent duplicate emails.
  // ERROR markers are eligible for retry.
  if (marker && !marker.endsWith("_ERROR")) return false;

  // Approved email waits for successful processing.
  if (expectedStatus === "Approved") {

    const processed = String(row[col["Processed"]] || "")
      .trim().toUpperCase();

    if (processed !== "YES") return false;
  }

  const email = String(row[col["Email"]] || "").trim();

  const playerName = String(row[col["Player Name"]] || "").trim();

  const myttId = expectedStatus === "Approved"
    ? String(row[col["MYTT ID"]] || "").trim()
    : "";

  if (!email) throw new Error("Player email is missing.");

  if (!playerName) throw new Error("Player name is missing.");

  if (expectedStatus === "Approved" && !myttId) {
    throw new Error("MYTT ID is missing.");
  }

  const cell = sheet.getRange(
    rowNumber,
    col["Email Notified"] + 1
  );

  const prefix = expectedStatus.toUpperCase();

  cell.setValue(prefix + "_SENDING");

  try {

    sendMyttDecisionEmail(
      email,
      playerName,
      expectedStatus,
      myttId,
      rejectionReason
    );

  } catch (error) {

    cell.setValue(prefix + "_ERROR");

    throw error;

  }

  cell.setValue(prefix + "_SENT");

  return true;
}


function handleMyttDecisionStatusEdit(e) {

  if (!e || !e.range) return;

  const range = e.range;

  // Only handle one edited cell at a time.
  if (range.getNumRows() !== 1 || range.getNumColumns() !== 1) {
    return;
  }

  const sheet = range.getSheet();

  if (sheet.getName() !== JOIN_SHEETS.REGISTRATION) {
    return;
  }

  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];

  const col = getColumnMap(headers);

  if (col["Status"] === undefined) return;

  if (col["Rejection Reason"] === undefined) {
    throw new Error("Missing column: Rejection Reason");
  }

  const editedColumn = range.getColumn();

  const statusColumn = col["Status"] + 1;

  const reasonColumn = col["Rejection Reason"] + 1;

  // Monitor Status and Rejection Reason.
  if (
    editedColumn !== statusColumn &&
    editedColumn !== reasonColumn
  ) {
    return;
  }

  const rowNumber = range.getRow();

  const currentStatus = String(
    sheet.getRange(rowNumber, statusColumn).getDisplayValue() || ""
  ).trim();

  // Only handle rejected players.
  if (currentStatus !== "Rejected") return;

  const lock = LockService.getScriptLock();

  lock.waitLock(30000);

  try {

    const sent = sendMyttDecisionEmailForRow_(
      sheet,
      rowNumber,
      "Rejected"
    );

    if (sent) {
      console.log("Rejection email sent for row " + rowNumber);
    }

  } finally {

    lock.releaseLock();

  }
}

function setupMyttDecisionEmailTrigger() {

  const ss = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID);

  const handler = "handleMyttDecisionStatusEdit";

  // Remove duplicate triggers for this handler only.
  ScriptApp.getProjectTriggers().forEach(function(trigger) {

    if (trigger.getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(trigger);
    }

  });

  ScriptApp
    .newTrigger(handler)
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  console.log("MYTT decision email trigger installed successfully.");
}


// Authorize MailApp without sending a test email.
function authorizeMyttDecisionEmail() {

  const remaining = MailApp.getRemainingDailyQuota();

  console.log(
    "Mail service authorized. Remaining daily recipients: " + remaining
  );

}


// Retry emails that previously failed.
function sendPendingDecisionEmails() {

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {

    const ss = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID);

    const sheet = ss.getSheetByName(JOIN_SHEETS.REGISTRATION);

    if (!sheet) throw new Error("Registration sheet not found.");

    const data = sheet.getDataRange().getValues();

    if (data.length < 2) return;

    const col = getColumnMap(data[0]);

    let sent = 0;
    let failed = 0;

    for (let i = 1; i < data.length; i++) {

      const row = data[i];
      const rowNumber = i + 1;

      const status = String(row[col["Status"]] || "").trim();

      const marker = String(row[col["Email Notified"]] || "").trim();

      const processed = String(row[col["Processed"]] || "")
        .trim().toUpperCase();

      // Only retry blank or ERROR records.
      if (marker && !marker.endsWith("_ERROR")) continue;

      const eligible =
        status === "Rejected" ||
        (status === "Approved" && processed === "YES");

      if (!eligible) continue;

      try {

        if (sendMyttDecisionEmailForRow_(sheet, rowNumber, status)) {
          sent++;
        }

      } catch (error) {

        failed++;

        console.error(
          "Email failed for row " + rowNumber + ": " + error.message
        );

      }

    }

    console.log(
      "Decision email retry completed. Sent: " + sent +
      ". Failed: " + failed
    );

  } finally {

    lock.releaseLock();

  }
}

function markExistingDecisionEmailsAsLegacy() {

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {

    const props = PropertiesService.getScriptProperties();

    const cursorKey = "MYTT_LEGACY_NEXT_ROW";
    const countKey = "MYTT_LEGACY_TOTAL_MARKED";
    const doneKey = "MYTT_LEGACY_MIGRATION_DONE";

    // Prevent repeating a completed migration.
    if (props.getProperty(doneKey) === "YES") {
      console.log("Migration already completed.");
      return;
    }

    const ss = SpreadsheetApp.openById(JOIN_SPREADSHEET_ID);
    const sheet = ss.getSheetByName(JOIN_SHEETS.REGISTRATION);

    if (!sheet) {
      throw new Error("Registration sheet not found.");
    }

    const lastRow = sheet.getLastRow();
    const lastColumn = sheet.getLastColumn();

    if (lastRow < 2) {
      props.setProperty(doneKey, "YES");
      console.log("No existing records found.");
      return;
    }

    const headers = sheet
      .getRange(1, 1, 1, lastColumn)
      .getDisplayValues()[0];

    const col = getColumnMap(headers);

    ["Status", "Processed", "Email Notified"].forEach(function(name) {
      if (col[name] === undefined) {
        throw new Error("Missing column: " + name);
      }
    });

    const startRow = Number(props.getProperty(cursorKey) || 2);
    const batchSize = 200;

    // Recover if the previous execution saved its final cursor.
    if (startRow > lastRow) {

      const total = Number(props.getProperty(countKey) || 0);

      props.setProperty(doneKey, "YES");
      props.deleteProperty(cursorKey);
      props.deleteProperty(countKey);

      console.log("Migration completed. Total LEGACY records: " + total);
      return;
    }

    const numRows = Math.min(
      batchSize,
      lastRow - startRow + 1
    );

    const statuses = sheet
      .getRange(startRow, col["Status"] + 1, numRows, 1)
      .getDisplayValues();

    const processed = sheet
      .getRange(startRow, col["Processed"] + 1, numRows, 1)
      .getDisplayValues();

    const notified = sheet
      .getRange(startRow, col["Email Notified"] + 1, numRows, 1)
      .getDisplayValues();

    let marked = 0;

    const output = notified.map(function(row, i) {

      const current = String(row[0] || "").trim();

      const status = String(statuses[i][0] || "")
        .trim().toLowerCase();

      const done = String(processed[i][0] || "")
        .trim().toUpperCase();

      // Preserve existing notification markers.
      if (current) return [current];

      // Old approved or rejected records.
      if (done === "YES" || status === "rejected") {
        marked++;
        return ["LEGACY"];
      }

      return [""];
    });

    sheet
      .getRange(
        startRow,
        col["Email Notified"] + 1,
        numRows,
        1
      )
      .setValues(output);

    const total = Number(props.getProperty(countKey) || 0) + marked;
    const nextRow = startRow + numRows;

    if (nextRow > lastRow) {

      props.setProperty(doneKey, "YES");

      props.deleteProperty(cursorKey);
      props.deleteProperty(countKey);

      console.log(
        "Migration completed! Total records marked LEGACY: " + total
      );

    } else {

      props.setProperty(cursorKey, String(nextRow));
      props.setProperty(countKey, String(total));

      console.log(
        "Batch completed. Rows: " +
        startRow + " - " + (nextRow - 1) +
        ". Marked: " + marked +
        ". Total: " + total +
        ". Run again to continue."
      );

    }

  } finally {

    lock.releaseLock();

  }
}

function uploadBlobToGitHub(
  filePath,
  blob,
  commitMessage
) {
  const props =
    PropertiesService
      .getScriptProperties();

  const token =
    props.getProperty(
      "GITHUB_TOKEN"
    );

  const owner =
    props.getProperty(
      "GITHUB_OWNER"
    );

  const repo =
    props.getProperty(
      "GITHUB_REPO"
    );

  const branch =
    props.getProperty(
      "GITHUB_BRANCH"
    ) || "main";

  if (
    !token ||
    !owner ||
    !repo
  ) {
    throw new Error(
      "Missing GitHub script properties: " +
      "GITHUB_TOKEN, GITHUB_OWNER, or GITHUB_REPO"
    );
  }

  const apiUrl =
    "https://api.github.com/repos/" +
    owner +
    "/" +
    repo +
    "/contents/" +
    filePath;

  let sha = null;

  const getResponse =
    UrlFetchApp.fetch(
      apiUrl +
      "?ref=" +
      encodeURIComponent(branch),
      {
        method: "get",
        headers: {
          Authorization:
            "token " + token,
          Accept:
            "application/vnd.github.v3+json"
        },
        muteHttpExceptions:
          true
      }
    );

  if (
    getResponse.getResponseCode() ===
    200
  ) {
    const fileData =
      JSON.parse(
        getResponse.getContentText()
      );

    sha =
      fileData.sha;
  }

  const payload = {
    message:
      commitMessage,
    content:
      Utilities.base64Encode(
        blob.getBytes()
      ),
    branch:
      branch
  };

  if (sha) {
    payload.sha =
      sha;
  }

  const putResponse =
    UrlFetchApp.fetch(
      apiUrl,
      {
        method: "put",
        headers: {
          Authorization:
            "token " + token,
          Accept:
            "application/vnd.github.v3+json"
        },
        contentType:
          "application/json",
        payload:
          JSON.stringify(payload),
        muteHttpExceptions:
          true
      }
    );

  const code =
    putResponse.getResponseCode();

  if (
    code !== 200 &&
    code !== 201
  ) {
    throw new Error(
      "GitHub upload failed: " +
      putResponse.getContentText()
    );
  }
}


function syncWebsite() {
  const ss =
    SpreadsheetApp
      .getActiveSpreadsheet();

  const dbSheet =
    ss.getSheetByName(
      "Player Database"
    );

  if (!dbSheet) {
    throw new Error(
      "Cannot find sheet: Player Database"
    );
  }

  ensureOptionalClubColumn_(dbSheet);
  const data =
    dbSheet
      .getDataRange()
      .getValues();

  const col =
    getColumnMap(
      data[0]
    );

  const players = [];

  for (
    let i = 1;
    i < data.length;
    i++
  ) {
    const row =
      data[i];

    const status =
      String(
        row[col["Status"]] || ""
      ).trim();

    if (
      status !== "Approved" &&
      status !== "Active"
    ) {
      continue;
    }

    players.push({
      myttId:
        row[col["MYTT ID"]],
      name:
        row[col["Player Name"]],
      grip:
        row[col["Grip"]],
      hand:
        row[col["Hand"]],
      blade:
        row[col["Blade"]],
      fh:
        row[col["FH"]],
      bh:
        row[col["BH"]],
      // Only a public approved avatar path is eligible for JSON export.
      photo: /^avatars\/MYTT\d+\.jpg$/.test(String(row[col["Photo"]] || ""))
        ? String(row[col["Photo"]]) : "",
      status:
        status,
      region: col.Region === undefined ? "" : row[col.Region],
      club: col.Club === undefined ? "Independent Player" : (row[col.Club] || "Independent Player"),
      joined:
        row[col["Joined"]]
    });
  }

  uploadTextToGitHub(
    "players.json",
    JSON.stringify(
      players,
      null,
      2
    ),
    "Update players.json"
  );

  SpreadsheetApp
    .getUi()
    .alert(
      "Website synced successfully. Players: " +
      players.length
    );
}


function uploadTextToGitHub(
  filePath,
  content,
  commitMessage
) {
  const blob =
    Utilities.newBlob(
      content,
      "application/json",
      filePath
    );

  uploadBlobToGitHub(
    filePath,
    blob,
    commitMessage
  );
}


/***********************
 * HELPERS
 ***********************/

function getColumnMap(headers) {
  const map = {};

  headers.forEach(
    function(h, i) {
      map[
        String(h).trim()
      ] = i;
    }
  );

  return map;
}


/**
 * Ensure a Club column exists without changing the order or contents of existing columns.
 * Existing players remain Independent Player unless an admin assigns a club.
 */
function ensureOptionalClubColumn_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  const existingIndex = headers.findIndex(function(header) {
    return cleanJoinText(header).toLowerCase() === "club";
  });
  if (existingIndex >= 0) {
    if (String(headers[existingIndex] || "").trim() !== "Club") {
      sheet.getRange(1, existingIndex + 1).setValue("Club");
    }
    return existingIndex;
  }
  const newColumn = lastColumn + 1;
  sheet.getRange(1, newColumn).setValue("Club");
  return newColumn - 1;
}


function getNextMyttIdNumber(
  dbData,
  idColIndex
) {
  let maxNumber = 0;

  for (
    let i = 1;
    i < dbData.length;
    i++
  ) {
    const id =
      String(
        dbData[i][idColIndex] || ""
      ).trim();

    const match =
      id.match(
        /^MYTT(\d+)$/
      );

    if (match) {
      const num =
        Number(match[1]);

      if (
        num > maxNumber
      ) {
        maxNumber =
          num;
      }
    }
  }

  return maxNumber + 1;
}


function cleanJoinText(value) {
  return String(
    value === null ||
    value === undefined
      ? ""
      : value
  )
    .trim()
    .replace(/\s+/g, " ");
}