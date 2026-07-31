"""
A small Martinez v. Apex-style document set used for tests and the demo run.
Text is representative and self-contained (no external files needed).
"""
from twelve_extract import Document

MAINTENANCE = Document(
    doc_id="DOC07",
    doc_kind="maintenance",
    bates_prefix="APX-MNT",
    pages=[
        # p.244 — the mismatched chamber
        "WORK ORDER WO-8841. UNIT 4417.\n"
        "COMPLAINT: RF brake chamber leaking air at fitting.\n"
        "CORRECTION: R&R RF SERVICE BRAKE CHAMBER. "
        "INSTALLED TYPE 24 LONG-STROKE, PART GC-2447-LS. "
        "Left side remained standard-stroke. "
        "CAGED, SET, LEAK CHECK OK, ROAD TEST OK.\n"
        "TECH: M. OROZCO   APPROVED: R. DELGADO",
        # p.245 — driver reports, dispositions
        "DRIVER REPORT #1 (Feb 3): truck pulls right under medium-hard braking. "
        "Disposition: MONITOR.\n"
        "DRIVER REPORT #2 (Feb 17): pull worse when loaded, steering tugs. "
        "Disposition: MONITOR.\n"
        "DRIVER REPORT #3 (Mar 3): truck pulls right, third report. "
        "Policy 5.4 required a Level 2 work order at the third report; none opened.",
    ],
)

ECM = Document(
    doc_id="DOC08",
    doc_kind="ecm",
    bates_prefix="LSVF",
    pages=[
        # p.13 — the brake trace
        "ECM DOWNLOAD. UNIT 4417. TIMES CLOCK-CORRECTED +00:02:14.\n"
        "14:32:01  64.3 mph  BRAKE OFF\n"
        "14:32:02  64.0 mph  BRAKE OFF  throttle 4%\n"
        "14:32:03  63.8 mph  BRAKE OFF\n"
        "14:32:05  63.1 mph  BRAKE ON\n"
        "No brake application between 14:32:01 and 14:32:05.",
    ],
)

DEPOSITION = Document(
    doc_id="DOC02",
    doc_kind="deposition",
    bates_prefix="DEPO-RJ",
    pages=[
        # p.122 — the driver's braking claim (will contradict the ECM)
        "Q. Did you release the brakes at any point before impact?\n"
        "A. No. I had the brakes applied the entire time. I never released them.\n"
        "Q. You are certain?\n"
        "A. Yes. The brakes were never released.",
    ],
)

ALL_DOCS = [MAINTENANCE, ECM, DEPOSITION]
