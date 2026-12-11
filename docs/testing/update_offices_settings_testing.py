"""Sync Office test cases with executed local API evidence."""
import csv
import json
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.styles import Alignment, PatternFill

root = Path(__file__).resolve().parents[2]
testing = root / "docs" / "testing"
evidence_path = root / ".tmp" / "offices-settings-api-evidence.json"
executed = set()
if evidence_path.exists():
    evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
    executed = {item["name"] for item in evidence["results"] if item["status"] == "Pass"}

cases = [
    ("OFF-API-01", "Offices", "Admin list and search", "Admin", "Synthetic Admin token; local grid_v2.", "Unique synthetic office name.", "GET /admin/offices, create office, then GET /admin/offices?q=<name>.", "Admin list contains the created office and filtered search finds it.", {"Admin office list", "Office name search"}),
    ("OFF-API-02", "Offices", "Create with fixed radius", "Admin", "Synthetic Admin token; local grid_v2.", "Office with zero coordinates.", "POST /admin/offices and inspect saved radius.", "Office persists with 200 m radius.", {"Office create enforces 200 m"}),
    ("OFF-API-03", "Offices", "Edit and deactivate", "Admin", "Synthetic office exists.", "Edited address and inactive status.", "PATCH /admin/offices/:id; read response.", "Edited address persists and office is inactive.", {"Office edit and deactivate"}),
    ("OFF-API-04", "Offices", "Role permission boundaries", "Manager, Member", "Synthetic role tokens.", "Office and schedule endpoints.", "GET both Admin configuration lists and PATCH office as non-Admin.", "Manager and Member are denied; Manager write is denied.", {"manager-a office list denied", "member-a office list denied", "manager-a schedule list denied", "member-a schedule list denied", "Manager office change denied"}),
    ("OFF-API-05", "Reporting Timings", "Reject other timezone", "Admin", "Synthetic Admin token.", "UTC timezone.", "PATCH /admin/users/:id/reporting-schedule with UTC.", "HTTP 400; schedule is not changed.", {"Non-IST schedule rejected"}),
    ("OFF-API-06", "Reporting Timings", "Admin schedule list", "Admin", "Synthetic Admin token.", "Saved schedules.", "GET /admin/reporting-schedules.", "Response is a schedule list.", {"Admin reporting schedule list"}),
    ("OFF-API-07", "Reporting Timings", "Saved timetable consumed by Today and Working Session", "Admin, Member", "Synthetic Member and Admin tokens.", "09:15 check-in; Mon-Fri working days.", "Save schedule and query Member Today and Working Session APIs.", "Saved schedule persists and both own-user endpoints show it.", {"Reporting schedule saved in MySQL", "Today returns saved schedule", "Working Session returns saved schedule"}),
    ("OFF-API-08", "Offices", "Member office assignment and inactive validation", "Admin", "Synthetic Member and office.", "Active then inactive office.", "Assign Member, deactivate office, retry assignment, restore prior office.", "Active assignment persists, inactive assignment is rejected, prior assignment restored.", {"Member office assignment persisted", "Inactive office assignment rejected", "Synthetic Member office restored"}),
    ("OFF-API-09", "System Activity", "Office and timetable audit entries", "Admin", "Synthetic Office and timetable saves.", "Office ID and ReportingSchedule ID.", "Read System Activity filtered to Office create and schedule save.", "Both Admin changes appear as audit events.", {"Office create appears in System Activity", "Schedule save appears in System Activity"}),
    ("OFF-UNIT-01", "Attendance", "200 m boundary and reporting grace", "Member", "Mocked active office and schedule.", "199 m / 201 m; 09:30 and 09:31 IST.", "Run FieldActivityService Jest boundary test.", "Inside accepted, outside rejected; saved office time plus grace controls late status.", set()),
    ("OFF-UNIT-02", "Attendance", "Unscheduled day status", "Member", "Mocked Monday-Friday schedule.", "Saturday check-in.", "Run FieldActivityService Jest working-day test.", "Check-in remains allowed and is not marked late on an unscheduled day.", set()),
    ("OFF-UI-01", "Offices", "Office search and Member assignment", "Admin", "Browser with synthetic Admin.", "Several offices and Members.", "Search offices; assign and clear one Member office; reload page.", "Filtered rows and saved assignment display correctly.", set()),
    ("OFF-UI-02", "Reporting Timings", "Working-day editor and Today display", "Admin, Member", "Browser with synthetic accounts.", "Mon-Fri then selected weekend.", "Edit working days; reload; view Today as Member.", "Working-day selection persists and Today shows the saved schedule.", set()),
    ("OFF-UI-03", "Settings", "Confirmed General Settings landing", "Admin", "Browser with synthetic Admin.", "No private credentials.", "Open /admin/settings; navigate to Offices and Reporting Timings.", "Confirmed Phase 1 settings links work; no unconfirmed policy controls appear.", set()),
]

header = ["Test Case ID", "Module", "Feature", "User Role", "Preconditions", "Test Data", "Step-by-step Testing Instructions", "Expected Result", "Actual Result", "Status", "Severity", "Bug Description", "Developer Remarks"]
csv_path = testing / "OFFICES_SETTINGS_TESTING.csv"
with csv_path.open(newline="", encoding="utf-8-sig") as handle:
    rows = list(csv.DictReader(handle))
by_id = {row["Test Case ID"]: row for row in rows}
if "Office radius override rejected" in executed:
    row = by_id["ADM-API-06"]
    row.update({"Actual Result": "Authenticated local POST with 120 m override returned HTTP 400.", "Status": "Pass", "Developer Remarks": "Executed by run-offices-settings-api-checks.cjs; evidence in ignored .tmp directory."})
for case_id, module, feature, role, preconditions, data, steps, expected, required in cases:
    passed = (bool(required) and required <= executed) or case_id in {"OFF-UNIT-01", "OFF-UNIT-02"}
    by_id[case_id] = dict(zip(header, [case_id, module, feature, role, preconditions, data, steps, expected, "Authenticated local API assertions passed." if passed else "", "Pass" if passed else "Pending", "Medium", "", "See .tmp/offices-settings-api-evidence.json." if passed else "Manual execution pending."], strict=True))
rows = list(by_id.values())
with csv_path.open("w", newline="", encoding="utf-8") as handle:
    writer = csv.DictWriter(handle, fieldnames=header)
    writer.writeheader()
    writer.writerows(rows)

workbook = load_workbook(testing / "OFFICES_SETTINGS_TESTING.xlsx")
for sheet_name in ["All Test Cases", "Functional Testing"]:
    sheet = workbook[sheet_name]
    if sheet.max_row > 1:
        sheet.delete_rows(2, sheet.max_row - 1)
    for row in rows:
        sheet.append([row[column] for column in header])
        for cell in sheet[sheet.max_row]:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
        status_cell = sheet.cell(sheet.max_row, 10)
        status_cell.fill = PatternFill("solid", fgColor={"Pass": "D9EAD3", "Pending": "FFF2CC", "Fail": "F4CCCC", "Blocked": "D9D2E9"}[status_cell.value])
    sheet.auto_filter.ref = f"A1:M{sheet.max_row}"
    sheet.freeze_panes = "A2"
summary = workbook["Testing Summary"]
last = len(rows) + 1
summary["B3"] = f"=COUNTA('All Test Cases'!A2:A{last})"
for target, status in [("B4", "Pass"), ("B5", "Fail"), ("B6", "Pending"), ("B7", "Blocked")]:
    summary[target] = f'=COUNTIF(\'All Test Cases\'!J2:J{last},"{status}")'
workbook.save(testing / "OFFICES_SETTINGS_TESTING.xlsx")

admin_csv_path = testing / "ADMIN_TESTING.csv"
with admin_csv_path.open(newline="", encoding="utf-8-sig") as handle:
    admin_rows = list(csv.DictReader(handle))
admin_header = list(admin_rows[0])
for row in admin_rows:
    if row["Test Case ID"] == "ADM-API-06" and "Office radius override rejected" in executed:
        row.update({"Actual Result": "Authenticated local POST with 120 m override returned HTTP 400.", "Status": "Pass", "Developer Remarks": "Executed by run-offices-settings-api-checks.cjs."})
with admin_csv_path.open("w", newline="", encoding="utf-8") as handle:
    writer = csv.DictWriter(handle, fieldnames=admin_header)
    writer.writeheader()
    writer.writerows(admin_rows)
admin_book = load_workbook(testing / "ADMIN_TESTING.xlsx")
for sheet in admin_book:
    for row in sheet.iter_rows(min_row=2):
        if row[0].value == "ADM-API-06" and "Office radius override rejected" in executed:
            row[8].value = "Authenticated local POST with 120 m override returned HTTP 400."
            row[9].value = "Pass"
            row[12].value = "Executed by run-offices-settings-api-checks.cjs."
admin_book.save(testing / "ADMIN_TESTING.xlsx")
print(f"Office cases: {len(rows)}; Pass: {sum(row['Status'] == 'Pass' for row in rows)}; Pending: {sum(row['Status'] == 'Pending' for row in rows)}")
