# Command-line tool that fills a development database with made-up demo data for today.

import argparse
import io
import random
import shutil
import sys
from datetime import date, datetime, time, timedelta, timezone

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import clinic_today, utcnow
from app.core.config import settings
from app.core.departments import HAU_DEPARTMENTS
from app.core.permissions import Role
from app.db.base import Base
from app.db.session import SessionLocal
from app.models import Patient, User, Visit
from app.models.enums import PatientType, Sex, VisitDisposition, VisitType
from app.schemas.appointment import AppointmentCancel, AppointmentCreate
from app.schemas.inventory import MedicineCreate, StockIn
from app.schemas.medkit import (
    IssueLine,
    MedkitCreate,
    MedkitIssue,
    MedkitRequestCreate,
    MedkitReturn,
    ReturnLine,
    TemplateItemIn,
)
from app.schemas.patient import MedicalExam, PatientCreate, PatientUpdate
from app.schemas.support import ReportCreate
from app.schemas.user import UserCreate
from app.schemas.visit import (
    AppointmentCheckIn,
    CancelVisit,
    CheckIn,
    CompleteVisit,
    ConsultationUpdate,
    DispenseMedicine,
    ReleaseFromAdmission,
    VisitRecordUpdate,
    VitalReadingCreate,
)
from app.services import (
    appointments,
    attachments,
    inventory,
    medkits,
    patients,
    reports,
    users,
    visits,
)

DEMO_PASSWORD = "hau-sync-demo"

USERS = [
    ("coordinator", "Salazar, CJ", Role.COORDINATOR, "Clinic Coordinator"),
    ("nurse", "Reyes, Ana", Role.CLINIC_STAFF, "Nurse"),
    ("assistant", "Cruz, Ben", Role.CLINIC_STAFF, "Student Assistant"),
    ("doctor", "Dr. Villareal", Role.DOCTOR, "Attending Physician"),
]

BASIC_ED = HAU_DEPARTMENTS[-1]

# Made-up people. (ID number, last name, first name, type, sex, age, department,
# allergies, medical conditions, activity restrictions)
PATIENTS = [
    ("20241014", "Santos", "Maria", "student", "female", 20, "School of Computing",
     None, "Asthma", "No strenuous physical activity"),
    ("20251011", "Reyes", "Paolo", "student", "male", 19, "School of Business and Accountancy",
     None, None, None),
    ("EMP-0109", "Garcia", "Liza", "employee", "female", 42, "Registrar", "Ibuprofen", None, None),
    ("20231010", "Mendoza", "Carlo", "student", "male", 21,
     "School of Engineering and Architecture", None, None, None),
    ("20261015", "Bautista", "Ana", "student", "female", 18, BASIC_ED,
     "Penicillin", "G6PD deficiency", None),
    ("20241008", "Lim", "Joseph", "student", "male", 20,
     "School of Nursing and Allied Medical Sciences", None, None, None),
    ("20221187", "Villanueva", "Rosa", "student", "female", 22, "School of Education",
     None, "Asthma", None),
    ("20240556", "Panergo", "Mark", "student", "male", 20, "School of Computing",
     None, None, None),
    ("EMP-0042", "Miranda", "Ramon", "employee", "male", 45, "Finance Office",
     None, "Hypertension", None),
    ("20230871", "Torres", "Bianca", "student", "female", 21, "School of Arts and Sciences",
     None, None, None),
    ("20250314", "Aguilar", "Nico", "student", "male", 19,
     "School of Hospitality and Tourism Management", None, None, None),
    ("20220459", "Castro", "Jenny", "student", "female", 22, "School of Business and Accountancy",
     "Seafood", None, None),
    ("20240902", "Navarro", "Kyle", "student", "male", 20, "School of Computing",
     None, "Migraine", None),
    ("20250677", "Flores", "Andrea", "student", "female", 19,
     "School of Nursing and Allied Medical Sciences", None, None, None),
    ("20231245", "Pascual", "Miguel", "student", "male", 21,
     "School of Engineering and Architecture", "Sulfa drugs", None, None),
    ("20260188", "Soriano", "Carmela", "student", "female", 17, BASIC_ED, None, None, None),
    ("20260203", "Ocampo", "Daniel", "student", "male", 16, BASIC_ED, None, "Asthma",
     "No contact sports"),
    ("20241567", "Manalo", "Trisha", "student", "female", 20, "School of Arts and Sciences",
     None, None, None),
    ("20230392", "Tolentino", "Jerome", "student", "male", 22,
     "College of Criminal Justice Education and Forensics", None, None, None),
    ("20250841", "Dizon", "Patricia", "student", "female", 19, "School of Education",
     "Aspirin", None, None),
    ("20221930", "Gonzales", "Renz", "student", "male", 23,
     "School of Engineering and Architecture", None, None, None),
    ("20240115", "Yap", "Clarisse", "student", "female", 20,
     "School of Business and Accountancy", None, "Hyperacidity", None),
    ("EMP-0217", "Salonga", "Teresita", "employee", "female", 51, "Library",
     None, "Diabetes (type 2)", None),
    ("EMP-0088", "Pineda", "Arnel", "employee", "male", 38, "Physical Plant Office",
     None, None, "No heavy lifting for two weeks"),
    ("EMP-0154", "Rivera", "Joanna", "employee", "female", 33, "Human Resource Development Office",
     None, None, None),
]

MEDICINES = [
    ("Paracetamol", "500 mg", "tablet", 240, 50),
    ("Mefenamic Acid", "500 mg", "capsule", 26, 20),
    ("Cetirizine", "10 mg", "tablet", 90, 20),
    ("Loperamide", "2 mg", "capsule", 40, 15),
    ("Oral Rehydration Salts", "", "sachet", 12, 15),
    ("Salbutamol Nebule", "2.5 mg", "nebule", 30, 10),
    ("Ibuprofen", "200 mg", "tablet", 120, 30),
    ("Antacid (Aluminum + Magnesium)", "", "tablet", 18, 20),
    ("Povidone-Iodine Solution", "10%", "bottle", 4, 5),
    ("Elastic Bandage", "4 in", "roll", 15, 5),
]

# Past visits, so the reports and their charts have a trend to show. Each entry is
# (months before the current one, number of visits); the quiet month is a term break.
HISTORY = [(8, 38), (7, 56), (6, 71), (5, 44), (4, 23), (3, 4), (2, 19), (1, 64)]
# Weighted the way the clinic described its days: headaches, dizziness and colds first.
PAST_COMPLAINTS = (
    ["Headache"] * 6 + ["Dizziness"] * 4 + ["Colds"] * 4 + ["Fever"] * 3
    + ["Stomach ache"] * 2 + ["Dysmenorrhea"] * 2 + ["Wound", "Sprain", "Toothache", "Cough"]
)
PAST_TYPES = (
    [VisitType.CONSULTATION] * 5 + [VisitType.MEDICINE_REQUEST] * 3
    + [VisitType.TREATMENT] * 2 + [VisitType.EXCUSE_LETTER, VisitType.MEDICAL_CLEARANCE]
)
PAST_OUTCOMES = (
    [VisitDisposition.RETURNED] * 7 + [VisitDisposition.SENT_HOME] * 2
    + [VisitDisposition.REFERRED]
)

# The medicines boxed on the dispensary form (FM-SSA-MDS-8033) that are not in MEDICINES yet.
KIT_MEDICINES = [
    ("Meclizine Hydrochloride", "25 mg", "tablet", 60, 15),
    ("Phenylpropanolamine HCl + Chlorphenamine Maleate + Paracetamol", "", "tablet", 80, 20),
    ("Hyoscine N-Butylbromide", "10 mg", "tablet", 50, 15),
    ("Aluminum OH + Magnesium OH + Simethicone", "", "tablet", 60, 15),
    ("Loratadine", "10 mg", "tablet", 70, 15),
]

# The standard contents in the form's order, with how many of each go in a kit.
KIT_CONTENTS = [
    ("Meclizine Hydrochloride", 10),
    ("Phenylpropanolamine HCl + Chlorphenamine Maleate + Paracetamol", 10),
    ("Hyoscine N-Butylbromide", 10),
    ("Aluminum OH + Magnesium OH + Simethicone", 10),
    ("Loperamide", 10),
    ("Loratadine", 10),
    ("Mefenamic Acid", 10),
    ("Paracetamol", 20),
]


class NotADemoDatabase(Exception):
    """The database holds accounts the demo did not create, so it may hold real records."""


def _pdf(lines: list[str]) -> bytes:
    """A one-page PDF with the given lines, small enough to build by hand."""
    text = "BT /F1 12 Tf 72 740 Td 16 TL " + " ".join(
        "(" + line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") + ") Tj T*"
        for line in lines) + " ET"
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        "/Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(text)} >>\nstream\n{text}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(f"{number} 0 obj\n{body}\nendobj\n".encode("latin-1"))
    xref = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        out.write(f"{offset:010d} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n"
              .encode())
    return out.getvalue()


def _attach(db, patient: Patient, filename: str, description: str, lines: list[str],
            actor: User, visit: Visit | None = None) -> None:
    upload = UploadFile(file=io.BytesIO(_pdf(lines)), filename=filename)
    attachments.save(db, patient.id, upload, actor,
                     visit_id=visit.id if visit else None, description=description)


def _first_of_month(today: date, months_ago: int) -> date:
    first = today.replace(day=1)
    for _ in range(months_ago):
        first = (first - timedelta(days=1)).replace(day=1)
    return first


def _late_entry(db, rng, people: list[Patient], nurse: User, day: date) -> None:
    """A completed visit on an earlier day, entered the way a late entry is."""
    outcome = rng.choice(PAST_OUTCOMES)
    visit = visits.check_in(db, CheckIn(
        patient_id=rng.choice(people).id, complaint=rng.choice(PAST_COMPLAINTS),
        visit_type=rng.choice(PAST_TYPES), visit_date=day), nurse)
    visits.update_record(db, visit.id, VisitRecordUpdate(
        referred=outcome is VisitDisposition.REFERRED,
        guardian_notified=outcome is VisitDisposition.SENT_HOME), nurse)
    visits.complete(db, visit.id, CompleteVisit(disposition=outcome), nurse)
    # Between 8 and 4 in the clinic on that day (UTC+8), not the moment the seed ran.
    arrived = datetime(day.year, day.month, day.day, rng.randrange(0, 8), rng.randrange(60),
                       tzinfo=timezone.utc)
    visit.checked_in_at = arrived
    visit.completed_at = arrived + timedelta(minutes=rng.randrange(10, 40))
    db.commit()


def seed_history(db, people: list[Patient], nurse: User, today: date) -> None:
    """Completed visits in the months before this one, and on this month's earlier school days."""
    rng = random.Random(2026)
    for months_ago, count in HISTORY:
        first = _first_of_month(today, months_ago)
        for _ in range(count):
            day = first + timedelta(days=rng.randrange(28))
            while day.weekday() == 6:  # The clinic is closed on Sundays.
                day += timedelta(days=1)
            _late_entry(db, rng, people, nurse, day)
    day = today.replace(day=1)
    while day < today:
        if day.weekday() != 6:
            for _ in range(rng.randrange(2, 6)):
                _late_entry(db, rng, people, nurse, day)
        day += timedelta(days=1)


def seed_today(db, people: dict, stock: dict, accounts: dict, today: date) -> None:
    """A clinic day in progress: visits at every stage and appointments in every state."""
    nurse, assistant = accounts["nurse"], accounts["assistant"]
    doctor, coordinator = accounts["doctor"], accounts["coordinator"]

    def arrive(last, complaint, minutes_ago, by=nurse, **options):
        visit = visits.check_in(
            db, CheckIn(patient_id=people[last].id, complaint=complaint, **options), by)
        visit.checked_in_at = utcnow() - timedelta(minutes=minutes_ago)
        db.commit()
        return visit

    def finish(visit, minutes_ago, by=nurse, **options):
        visits.complete(db, visit.id, CompleteVisit(**options), by)
        visit.completed_at = utcnow() - timedelta(minutes=minutes_ago)
        db.commit()

    # Done and gone.
    letter = arrive("Torres", "Excuse letter for missed quiz", 190, by=assistant,
                    visit_type=VisitType.EXCUSE_LETTER)
    visits.update_record(db, letter.id, VisitRecordUpdate(
        temperature_c=36.5, remarks="Absent yesterday due to fever, now afebrile"), assistant)
    finish(letter, 180, by=assistant)

    clearance = arrive("Aguilar", "Medical clearance for OJT", 165,
                       visit_type=VisitType.MEDICAL_CLEARANCE)
    visits.update_record(db, clearance.id, VisitRecordUpdate(
        temperature_c=36.6, bp_systolic=118, bp_diastolic=76, pulse_rate=72,
        weight_kg=64.5, height_cm=171), nurse)
    visits.update_consultation(db, clearance.id, ConsultationUpdate(
        consultation_notes="Fit for on-the-job training", diagnosis="Physically fit"), doctor)
    finish(clearance, 150, by=doctor)

    headache = arrive("Castro", "Headache", 130, visit_type=VisitType.MEDICINE_REQUEST)
    visits.dispense(db, headache.id, DispenseMedicine(
        medicine_id=stock["Paracetamol"].id, quantity=2, instructions="1 tablet every 4 hours"),
        nurse)
    finish(headache, 125)

    wound = arrive("Lim", "Minor wound", 70, visit_type=VisitType.TREATMENT)
    visits.update_record(db, wound.id, VisitRecordUpdate(
        temperature_c=36.7, assessment="Superficial abrasion, left knee",
        treatment="Wound cleaned and dressed"), nurse)
    visits.update_consultation(db, wound.id, ConsultationUpdate(
        consultation_notes="No sign of infection", diagnosis="Abrasion"), doctor)
    finish(wound, 55, by=doctor)

    # Admitted to rest, then back to work.
    rested = arrive("Miranda", "Elevated blood pressure", 140)
    visits.update_record(db, rested.id, VisitRecordUpdate(
        bp_systolic=150, bp_diastolic=95, pulse_rate=90), nurse)
    finish(rested, 130, disposition=VisitDisposition.ADMITTED)
    visits.release_from_admission(
        db, rested.id, ReleaseFromAdmission(disposition=VisitDisposition.RETURNED), nurse)
    rested.released_at = utcnow() - timedelta(minutes=60)
    db.commit()

    # A check-in made twice by mistake, cancelled.
    twice = arrive("Flores", "Colds", 95, by=assistant)
    visits.cancel(db, twice.id, CancelVisit(reason="Checked in twice by mistake"), assistant)

    # Still in the clinic, at every stage.
    migraine = arrive("Navarro", "Migraine with nausea", 80)
    visits.update_record(db, migraine.id, VisitRecordUpdate(
        temperature_c=36.8, bp_systolic=120, bp_diastolic=80,
        assessment="Known migraine, photophobic"), nurse)
    finish(migraine, 70, disposition=VisitDisposition.ADMITTED)

    dizzy = arrive("Garcia", "Dizziness", 44)
    visits.update_record(db, dizzy.id, VisitRecordUpdate(
        bp_systolic=100, bp_diastolic=60, pulse_rate=88), nurse)

    ankle = arrive("Mendoza", "Sprained ankle", 35)
    visits.update_record(db, ankle.id, VisitRecordUpdate(
        assessment="Swelling, right ankle", treatment="Cold compress, elevated"), nurse)
    visits.update_consultation(db, ankle.id, ConsultationUpdate(
        consultation_notes="Mild swelling, able to bear weight"), doctor)

    fever = arrive("Reyes", "Fever and headache", 27)
    visits.update_record(db, fever.id, VisitRecordUpdate(
        temperature_c=38.3, assessment="Febrile, alert"), nurse)
    visits.dispense(db, fever.id, DispenseMedicine(
        medicine_id=stock["Paracetamol"].id, quantity=2,
        instructions="1 tablet every 4 hours"), nurse)

    stomach = arrive("Yap", "Stomach ache after lunch", 18, by=assistant)
    visits.update_record(db, stomach.id, VisitRecordUpdate(temperature_c=36.9), assistant)
    visits.dispense(db, stomach.id, DispenseMedicine(
        medicine_id=stock["Antacid (Aluminum + Magnesium)"].id, quantity=2), assistant)

    breathing = arrive("Santos", "Difficulty breathing", 12)
    visits.update_record(db, breathing.id, VisitRecordUpdate(
        oxygen_saturation=94, respiratory_rate=24, pulse_rate=104,
        assessment="Wheezing, known asthmatic"), nurse)
    visits.add_vital_reading(db, breathing.id, VitalReadingCreate(
        oxygen_saturation=96, respiratory_rate=20, pulse_rate=96), nurse)

    arrive("Manalo", "Colds and cough", 7, by=assistant)

    cramps = arrive("Bautista", "Dysmenorrhea", 2, visit_type=VisitType.MEDICINE_REQUEST)
    visits.dispense(db, cramps.id, DispenseMedicine(
        medicine_id=stock["Mefenamic Acid"].id, quantity=8), nurse)

    # Today's appointments. The coordinator's bookings are confirmed as they are made.
    def book(last, day, start, reason, by=coordinator, minutes=30):
        end = (datetime.combine(day, start) + timedelta(minutes=minutes)).time()
        return appointments.create(db, AppointmentCreate(
            patient_id=people[last].id, scheduled_date=day, start_time=start, end_time=end,
            reason=reason), by)

    missed = book("Gonzales", today, time(8, 0), "Follow-up: wound dressing")
    appointments.mark_no_show(db, missed.id, coordinator)

    asthma = book("Villanueva", today, time(9, 0), "Follow-up: asthma")
    follow_up = appointments.check_in(db, asthma.id, AppointmentCheckIn(), nurse)
    visits.complete(db, follow_up.id, CompleteVisit(), nurse)

    book("Panergo", today, time(10, 30), "Medical clearance for PE", by=nurse)
    book("Salonga", today, time(13, 0), "Blood sugar monitoring")
    # Booked for the afternoon, but the headache brought her in as a walk-in this morning.
    walked_in = book("Castro", today, time(13, 30), "Consultation: frequent headaches", by=nurse)
    appointments.cancel(db, walked_in.id, AppointmentCancel(
        reason="Seen as a walk-in this morning"), coordinator)
    book("Miranda", today, time(14, 0), "BP monitoring", by=nurse)
    book("Pineda", today, time(15, 30), "Back pain follow-up")

    # The days ahead, some still waiting for the coordinator.
    ahead = [
        ("Garcia", 1, time(9, 0), "Follow-up check", nurse),
        ("Ocampo", 1, time(10, 0), "Asthma action plan review", coordinator),
        ("Dizon", 2, time(13, 30), "Consultation: recurring headaches", nurse),
        ("Pascual", 3, time(9, 30), "Medical clearance for intramurals", nurse),
        ("Rivera", 4, time(11, 0), "Annual physical exam", coordinator),
        ("Soriano", 6, time(8, 30), "Pre-enrollment medical", coordinator),
        ("Tolentino", 7, time(14, 0), "Medical clearance for ROTC", nurse),
        ("Salonga", 9, time(13, 0), "Blood sugar monitoring", coordinator),
        ("Navarro", 11, time(10, 0), "Migraine follow-up", nurse),
    ]
    for last, days, start, reason, by in ahead:
        day = today + timedelta(days=days)
        if day.weekday() == 6:
            day += timedelta(days=1)
        book(last, day, start, reason, by=by)


def seed_medkits(db, stock: dict, nurse: User, coordinator: User, today: date) -> None:
    """Four kits, the standard contents, and one loan in each state, one of them overdue."""
    for name, strength, form, quantity, threshold in KIT_MEDICINES:
        stock[name] = inventory.create(db, MedicineCreate(
            name=name, strength=strength, form=form, unit=form,
            quantity_on_hand=quantity, low_stock_threshold=threshold), coordinator)
    medkits.set_template(db, [
        TemplateItemIn(medicine_id=stock[name].id, default_quantity=quantity)
        for name, quantity in KIT_CONTENTS], coordinator)
    kits = [medkits.create_kit(db, MedkitCreate(kit_number=number, label=label), coordinator)
            for number, label in [(1, "Red bag"), (2, "Blue bag"), (3, "Grey box"),
                                  (4, "Green pouch")]]

    def request(activity, organization, days_ahead, person):
        return medkits.create_request(db, MedkitRequestCreate(
            organization=organization, activity=activity,
            activity_date=today + timedelta(days=days_ahead), venue="University gym",
            person_responsible=person, contact_number="0917 555 0111",
            requested_by=person, request_date=today + timedelta(days=min(days_ahead, 0) - 2)),
            nurse)

    def contents(*names):
        return [IssueLine(medicine_id=stock[name].id, quantity=quantity)
                for name, quantity in KIT_CONTENTS if name in names]

    done = request("Freshmen orientation", "Office of Student Affairs", -7, "Tan, Carla")
    done = medkits.issue(db, done.id, MedkitIssue(
        medkit_id=kits[0].id, items=contents("Paracetamol", "Mefenamic Acid", "Loperamide")), nurse)
    medkits.return_kit(db, done.id, MedkitReturn(items=[
        ReturnLine(item_id=item.id, quantity_returned=item.quantity_issued - 3)
        for item in done.items]), nurse)

    out = request("Intramurals 2026", "Junior Philippine Computer Society", 1, "Ramos, Paul")
    medkits.issue(db, out.id, MedkitIssue(
        medkit_id=kits[1].id, items=contents(*(name for name, _ in KIT_CONTENTS))), nurse)

    late = request("Department acquaintance party", "Engineering Student Council", -3,
                   "Velasco, Iris")
    medkits.issue(db, late.id, MedkitIssue(
        medkit_id=kits[3].id, items=contents("Paracetamol", "Loratadine", "Meclizine Hydrochloride")),
        nurse)

    request("Foundation day fun run", "HAU Athletics Office", 6, "Navarro, Liza")
    # The loan whose activity has passed is flagged and the staff are told, once.
    medkits.flag_overdue(db)


def seed(db: Session) -> dict:
    """Fills an empty database with the demo. Returns how many of each kind were made."""
    accounts = {}
    for username, full_name, role, job_title in USERS:
        accounts[username] = users.create_user(
            db, UserCreate(username=username, full_name=full_name, role=role,
                           job_title=job_title, password=DEMO_PASSWORD), actor=None)
    nurse, coordinator = accounts["nurse"], accounts["coordinator"]

    today = clinic_today()
    people = {}
    for (number, last, first, kind, sex, age, department,
         allergies, conditions, activity) in PATIENTS:
        people[last] = patients.create(db, PatientCreate(
            patient_type=PatientType(kind), id_number=number, last_name=last,
            first_name=first, sex=Sex(sex), birth_date=date(today.year - age, 1, 15),
            department=department, allergies=allergies, medical_conditions=conditions,
            activity_restrictions=activity, consent_on_file=True), nurse)
    # Visitors: the clinic numbers Others patients itself when they have no ID.
    people["Domingo"] = patients.create(db, PatientCreate(
        patient_type=PatientType.OTHER, last_name="Domingo", first_name="Teresa",
        other_description="Visitor – parent of a Grade 3 student", sex=Sex.FEMALE,
        birth_date=date(today.year - 38, 1, 15), consent_on_file=True), nurse)
    people["Bernardo"] = patients.create(db, PatientCreate(
        patient_type=PatientType.OTHER, last_name="Bernardo", first_name="Ernesto",
        other_description="Security guard (agency)", sex=Sex.MALE,
        birth_date=date(today.year - 47, 1, 15), consent_on_file=True), nurse)

    # The baseline examination of the medical record forms, filled in for one learner
    # (FM-SSA-MDS-8008) and one employee (FM-SSA-MDS-8018), so both print with answers.
    patients.update(db, people["Santos"].id, PatientUpdate(
        program_or_position="BSIT 2 – A", guardian_name="Rosa Santos",
        guardian_relationship="Mother", guardian_contact="0917 555 0142",
        medical_exam=MedicalExam(
            examined_on=today - timedelta(days=90), examined_by="Dr. Andres Lim",
            height_cm=156, weight_kg=48, heent="Normal", neck="No lymphadenopathy",
            lungs="Occasional wheezing, clear today", abdomen="Soft, non-tender",
            extremities="Normal", skin="No lesions", previous_hospitalization=True,
            hospitalization_details="Asthma attack, March 2024", has_allergies=False,
            asthma=True, diabetes=False, hypertension=False, heart_disease=False,
            bone_fracture=False, surgical_procedure=False, convulsion_seizure=False,
            other_systemic_disease=False, family_diabetes=False, family_hypertension=True,
        )), nurse)
    patients.update(db, people["Salonga"].id, PatientUpdate(
        civil_status="Married", nationality="Filipino", religion="Roman Catholic",
        nature_of_work="Librarian – office work", address="Sto. Rosario, Angeles City",
        medical_exam=MedicalExam(
            examined_on=today - timedelta(days=60), examined_by="Dr. Andres Lim",
            height_cm=152, weight_kg=63, temperature_c=36.5, heent="Wears corrective lenses",
            neck="Normal", lungs="Clear", abdomen="Normal", extremities="Normal",
            skin="Normal", obgyn_history="G3P3 (3003). Menopause at 49.",
            remarks="Type 2 diabetes, on maintenance medication.",
            recommendations="Monthly blood sugar monitoring at the clinic.",
        )), nurse)

    stock = {}
    for name, strength, form, quantity, threshold in MEDICINES:
        stock[name] = inventory.create(db, MedicineCreate(
            name=name, strength=strength, form=form, unit=form,
            quantity_on_hand=quantity, low_stock_threshold=threshold), coordinator)
    # A delivery this week, so the stock history shows more than releases.
    inventory.stock_in(db, stock["Cetirizine"].id, StockIn(
        quantity=60, reason="Delivery from the university supply office"), coordinator)
    inventory.stock_in(db, stock["Ibuprofen"].id, StockIn(
        quantity=100, reason="Delivery from the university supply office"), coordinator)

    seed_history(db, list(people.values()), nurse, today)
    seed_today(db, people, stock, accounts, today)

    # Files on the patient record.
    _attach(db, people["Santos"], "CBC-result.pdf", "Complete blood count from the hospital lab", [
        "Complete Blood Count (made-up demo result)", "Patient: Santos, Maria",
        "Hemoglobin: 128 g/L   Hematocrit: 0.39", "WBC: 7.2 x10^9/L   Platelets: 250 x10^9/L",
        "Interpretation: within normal limits"], nurse)
    _attach(db, people["Salonga"], "FBS-result.pdf", "Fasting blood sugar", [
        "Fasting Blood Sugar (made-up demo result)", "Patient: Salonga, Teresita",
        "FBS: 6.8 mmol/L (reference 3.9 - 5.5)", "Remarks: for follow-up with attending physician"],
        nurse)
    _attach(db, people["Aguilar"], "OJT-medical-form.pdf", "Signed OJT medical form", [
        "On-the-Job Training Medical Form (made-up demo)", "Student: Aguilar, Nico",
        "Fit for training: YES"], nurse)

    # A record taken out of use, so the Archive page has something to show.
    archived = patients.create(db, PatientCreate(
        patient_type=PatientType.STUDENT, id_number="20190233", last_name="Aquino",
        first_name="Leo", sex=Sex.MALE, birth_date=date(today.year - 25, 1, 15),
        department="School of Business and Accountancy", consent_on_file=True), nurse)
    patients.set_archived(db, archived.id, True, coordinator)
    people["Aquino"] = archived

    seed_medkits(db, stock, nurse, coordinator, today)

    # Last month's report, saved the way the clinic submits it.
    last_month_end = today.replace(day=1) - timedelta(days=1)
    last_month = last_month_end.replace(day=1)
    reports.generate(db, ReportCreate(
        title=f"Monthly clinic report – {last_month:%B %Y}",
        period_start=last_month, period_end=last_month_end), coordinator)

    return {
        "accounts": len(USERS),
        "patients": len(people),
        "medicines": len(MEDICINES) + len(KIT_MEDICINES),
        "visits": db.scalar(select(func.count()).select_from(Visit)),
    }


def reset(db: Session) -> None:
    """Backs up, then empties the database and the uploaded files, for a fresh demo.

    Refuses if any account is not one of the demo's: then the database may hold real
    patients, and it must never be emptied by this script.
    """
    demo = {username for username, *_ in USERS}
    others = db.scalars(select(User.username).where(User.username.not_in(demo))).all()
    if others:
        raise NotADemoDatabase(
            "This database has accounts the demo did not create "
            f"({', '.join(sorted(others))}), so it may hold real records. Nothing was changed.")

    from scripts import backup  # Here, so the seed alone does not need the backup's imports.
    if db.scalar(select(func.count()).select_from(User)):
        print(f"Backed up the old demo to {backup.create()}")

    for table in reversed(Base.metadata.sorted_tables):
        db.execute(table.delete())
    db.commit()
    if settings.upload_dir.is_dir():
        for entry in settings.upload_dir.iterdir():
            if entry.is_dir():
                shutil.rmtree(entry)
            else:
                entry.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description="Fill the database with made-up demo data.")
    parser.add_argument(
        "--reset", action="store_true",
        help="Back up and replace an existing demo, so it shows today. Refuses on real data.")
    args = parser.parse_args()

    with SessionLocal() as db:
        if args.reset:
            try:
                reset(db)
            except NotADemoDatabase as error:
                print(error, file=sys.stderr)
                return 1
        elif db.scalar(select(func.count()).select_from(User)) or db.scalar(
            select(func.count()).select_from(Patient)
        ):
            print("The database already has data. The demo seed only runs on an empty one; "
                  "use --reset to replace an existing demo.", file=sys.stderr)
            return 1

        counts = seed(db)

    print(f"Seeded {counts['accounts']} accounts, {counts['patients']} patients, "
          f"{counts['medicines']} medicines and {counts['visits']} visits for {clinic_today():%A, %d %B %Y}.")
    print(f"Log in as coordinator, nurse, assistant or doctor with password: {DEMO_PASSWORD}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
